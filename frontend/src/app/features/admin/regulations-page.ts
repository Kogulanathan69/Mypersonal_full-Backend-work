import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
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
import { RegulationApi, RegulationDocument } from './regulation-api';
import { RegulationBanner } from './regulation-banner';

/** Regulation review home: source documents, extraction jobs and a way into the rule candidates. */
@Component({
  selector: 'bm-admin-regulations',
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
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Regulations review</h1>
      <p class="mt-2 max-w-2xl text-muted">
        Extract candidate rules from a source document, review each one against its source page, and
        propose publication. Nothing here is an approved regulation.
      </p>
    </header>

    <bm-regulation-banner class="mt-6 block" />
    <p class="mt-4 text-sm">
      <a routerLink="/admin/regulations/candidates">All rule candidates</a>
    </p>

    <bm-admin-failure
      class="mt-4 block"
      heading="The extraction did not start"
      [error]="failure()"
      (reload)="reload()"
    />

    <section class="mt-8" aria-labelledby="documents-heading">
      <h2 id="documents-heading" class="text-xl font-semibold text-text">Source documents</h2>
      @if (documents.error(); as loadError) {
        <bm-error-state class="mt-3" [error]="loadError" (retry)="documents.load()" />
      } @else if (documents.loading() && !documents.data()) {
        <bm-skeleton class="mt-3 block" [lines]="3" />
      } @else if (documents.data(); as d) {
        @if (d.documents.length === 0) {
          <bm-empty-state
            class="mt-3 block"
            title="No source documents"
            message="The regulation service has no documents to extract from."
            icon="file-text"
          />
        } @else {
          <ul class="mt-3 flex flex-col gap-3">
            @for (doc of d.documents; track doc.documentId) {
              <li class="flex flex-wrap items-center justify-between gap-3 surface-card p-4">
                <div>
                  <p class="text-text">{{ doc.documentName }}</p>
                  <p class="text-xs text-muted">
                    {{ doc.authority || 'Authority not stated' }} ·
                    {{ doc.jurisdiction || 'Jurisdiction not stated' }} · {{ doc.chunkCount }}
                    passages
                  </p>
                </div>
                <div class="flex items-center gap-3">
                  @if (doc.synthetic) {
                    <bm-badge tone="warning">Synthetic</bm-badge>
                  }
                  <button
                    bmButton
                    size="sm"
                    variant="secondary"
                    type="button"
                    [disabled]="busy()"
                    [attr.aria-label]="'Start extraction for ' + doc.documentName"
                    (click)="start(doc)"
                  >
                    Start extraction
                  </button>
                </div>
              </li>
            }
          </ul>
        }
      }
    </section>

    <section class="mt-10" aria-labelledby="jobs-heading">
      <h2 id="jobs-heading" class="text-xl font-semibold text-text">Extraction jobs</h2>
      @if (jobs.error(); as loadError) {
        <bm-error-state class="mt-3" [error]="loadError" (retry)="jobs.load()" />
      } @else if (jobs.loading() && !jobs.data()) {
        <bm-skeleton class="mt-3 block" [lines]="3" />
      } @else if (jobs.data(); as list) {
        @if (list.length === 0) {
          <bm-empty-state
            class="mt-3 block"
            title="No extraction jobs yet"
            message="Start an extraction from a source document above."
            icon="activity"
          />
        } @else {
          <ul class="mt-3 divide-y divide-border border-y border-border">
            @for (job of list; track job.id) {
              <li class="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <a [routerLink]="['/admin/regulations/extractions', job.id]">{{
                    job.documentName
                  }}</a>
                  <p class="text-xs text-muted">
                    {{ job.createdAtUtc.slice(0, 10) }} · {{ job.candidateCount }} candidates ·
                    {{ job.conflictCount }} conflicts · {{ job.quarantinedCount }} quarantined
                  </p>
                </div>
                @if (job.synthetic) {
                  <bm-badge tone="warning">Synthetic</bm-badge>
                }
              </li>
            }
          </ul>
        }
      }
    </section>
  `,
})
export class AdminRegulationsPage implements OnInit {
  private readonly api = inject(RegulationApi);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  protected readonly documents = createLoader(() => this.api.documents());
  protected readonly jobs = createLoader(() => this.api.extractions());
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);

  ngOnInit(): void {
    this.documents.load();
    this.jobs.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.documents.load();
    this.jobs.load();
  }

  protected async start(doc: RegulationDocument): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Start an extraction?',
      message: `Candidate rules will be extracted from "${doc.documentName}". They are unverified drafts until a qualified review verifies them.`,
      confirmLabel: 'Start extraction',
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.api
      .startExtraction(doc.documentId)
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
