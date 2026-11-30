import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { createLoader } from './loader';
import { RegulationApi } from './regulation-api';
import { RegulationBanner } from './regulation-banner';
import { REVIEW_STATUSES, reviewTone } from './regulation-status';

const PAGE_SIZE = 25;

/** Rule candidates across all extractions, filtered by review status. */
@Component({
  selector: 'bm-admin-regulation-candidates',
  imports: [
    FormsModule,
    RouterLink,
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
    <header class="mt-4 border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Rule candidates</h1>
      <p class="mt-2 text-muted">Every candidate shows its source page and the original text.</p>
    </header>

    <bm-regulation-banner class="mt-6 block" />

    <div class="mt-6">
      <label for="candidate-status" class="mb-1.5 block text-sm font-medium text-text"
        >Review status</label
      >
      <select
        id="candidate-status"
        class="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3.5 text-text focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-focus"
        [ngModel]="status()"
        (ngModelChange)="setStatus($event)"
      >
        <option value="">All</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ s }}</option>
        }
      </select>
    </div>

    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as items) {
        @if (items.length === 0) {
          <bm-empty-state
            title="No candidates"
            message="Nothing matches this status."
            icon="file-text"
          />
        } @else {
          <ul class="divide-y divide-border border-y border-border">
            @for (c of items; track c.id) {
              <li class="py-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <a [routerLink]="['/admin/regulations/candidates', c.id]">{{ c.ruleKey }}</a>
                  <bm-badge [tone]="tone(c.reviewStatus)">{{ c.reviewStatus }}</bm-badge>
                </div>
                <p class="mt-1 text-sm text-text">{{ c.description }}</p>
                <p class="text-xs text-muted">
                  {{ c.category }} · {{ c.comparator }} {{ c.normalizedValue }}
                  {{ c.normalizedUnit }} · {{ c.sourceDocumentName }}, page
                  {{ c.sourcePdfPage ?? 'not stated' }}
                </p>
              </li>
            }
          </ul>
          <nav
            class="mt-4 flex items-center justify-between text-sm text-muted"
            aria-label="Candidate pages"
          >
            <button
              bmButton
              variant="secondary"
              size="sm"
              type="button"
              [disabled]="page() <= 1"
              (click)="goTo(page() - 1)"
            >
              Previous
            </button>
            <span>Page {{ page() }}</span>
            <button
              bmButton
              variant="secondary"
              size="sm"
              type="button"
              [disabled]="items.length < pageSize"
              (click)="goTo(page() + 1)"
            >
              Next
            </button>
          </nav>
        }
      }
    </div>
  `,
})
export class AdminRegulationCandidatesPage implements OnInit {
  private readonly api = inject(RegulationApi);

  protected readonly statuses = REVIEW_STATUSES;
  protected readonly tone = reviewTone;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly status = signal('');
  protected readonly page = signal(1);
  protected readonly view = createLoader(() =>
    this.api.candidates({ status: this.status(), page: this.page(), pageSize: PAGE_SIZE }),
  );

  ngOnInit(): void {
    this.view.load();
  }

  protected setStatus(value: string): void {
    this.status.set(value);
    this.page.set(1);
    this.view.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.view.load();
  }
}
