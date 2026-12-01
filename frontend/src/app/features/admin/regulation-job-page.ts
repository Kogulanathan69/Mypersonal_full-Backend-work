import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { toAppError } from '../../core/http/error-mapping';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminFailure } from './admin-failure';
import { createLoader } from './loader';
import { RegulationApi } from './regulation-api';
import { RegulationBanner } from './regulation-banner';
import { reviewTone } from './regulation-status';

/** One extraction job: the review package (summary and candidates), and a retry. */
@Component({
  selector: 'bm-admin-regulation-job',
  imports: [
    RouterLink,
    AdminFailure,
    Badge,
    Button,
    EmptyState,
    ErrorState,
    RegulationBanner,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text-sm"><a routerLink="/admin/regulations">← Regulations review</a></p>

    @if (view.error(); as loadError) {
      <bm-error-state class="mt-6" [error]="loadError" (retry)="view.load()" />
    } @else if (view.loading() && !view.data()) {
      <bm-skeleton class="mt-6 block" [lines]="6" />
    } @else if (view.data(); as pkg) {
      <header class="mt-4 border-b border-border pb-6">
        <h1 class="text-3xl leading-tight font-semibold text-text">{{ pkg.job.documentName }}</h1>
        <p class="mt-1 text-sm text-muted">
          Extraction from {{ pkg.job.createdAtUtc.slice(0, 10) }} · job {{ pkg.job.externalJobId }}
        </p>
      </header>

      <bm-regulation-banner class="mt-6 block" />
      <p class="mt-3 text-sm text-muted">{{ pkg.notice }}</p>

      <bm-admin-failure
        class="mt-4 block"
        heading="The retry did not start"
        [error]="failure()"
        (reload)="reload()"
      />

      <dl class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        @for (stat of stats(pkg.summary); track stat.label) {
          <div class="surface-card p-4">
            <dt class="text-sm text-muted">{{ stat.label }}</dt>
            <dd class="mt-1 text-2xl text-text">{{ stat.value }}</dd>
          </div>
        }
      </dl>

      <div class="mt-6">
        <button bmButton variant="secondary" type="button" [disabled]="busy()" (click)="retry()">
          Retry extraction
        </button>
      </div>

      <section class="mt-8" aria-labelledby="job-candidates-heading">
        <h2 id="job-candidates-heading" class="text-xl font-semibold text-text">Candidate rules</h2>
        @if (pkg.candidates.length === 0) {
          <bm-empty-state
            class="mt-3 block"
            title="No candidates"
            message="This extraction found no candidate rules."
            icon="file-text"
          />
        } @else {
          <ul class="mt-3 divide-y divide-border border-y border-border">
            @for (c of pkg.candidates; track c.id) {
              <li class="py-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <a [routerLink]="['/admin/regulations/candidates', c.id]">{{ c.ruleKey }}</a>
                  <bm-badge [tone]="tone(c.reviewStatus)">{{ c.reviewStatus }}</bm-badge>
                </div>
                <p class="mt-1 text-sm text-text">{{ c.description }}</p>
                <p class="text-xs text-muted">
                  {{ c.comparator }} {{ c.normalizedValue }} {{ c.normalizedUnit }} · source page
                  {{ c.sourcePdfPage ?? 'not stated' }}
                </p>
              </li>
            }
          </ul>
        }
      </section>
    }
  `,
})
export class AdminRegulationJobPage implements OnInit {
  /** Route parameter `:jobId`. */
  readonly jobId = input.required<string>();
  private readonly api = inject(RegulationApi);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  protected readonly tone = reviewTone;
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() => this.api.reviewPackage(this.jobId()));

  ngOnInit(): void {
    this.view.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected stats(s: {
    total: number;
    pending: number;
    needsCorrection: number;
    expertVerified: number;
    rejected: number;
    unresolvedJurisdiction: number;
    withConflicts: number;
  }): readonly { label: string; value: number }[] {
    return [
      { label: 'Candidates', value: s.total },
      { label: 'Pending review', value: s.pending },
      { label: 'Needs correction', value: s.needsCorrection },
      { label: 'Expert verified', value: s.expertVerified },
      { label: 'Rejected', value: s.rejected },
      { label: 'Jurisdiction unresolved', value: s.unresolvedJurisdiction },
      { label: 'With conflicts', value: s.withConflicts },
    ];
  }

  protected async retry(): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Retry this extraction?',
      message:
        'A new extraction job is created from the same document. The old job stays as it is.',
      confirmLabel: 'Retry extraction',
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.api
      .retryExtraction(this.jobId())
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          void this.router.navigate(['/admin/regulations/extractions', result.job.id]);
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
  }
}
