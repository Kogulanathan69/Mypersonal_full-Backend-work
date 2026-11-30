import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { Skeleton } from '../../../shared/ui/skeleton/skeleton';
import {
  AlternativeComparison,
  CustomerApi,
  GenerationJob,
  LayoutCandidate,
} from '../customer-api';
import { PlanCanvas } from '../plans/plan-canvas';

type Row = AlternativeComparison['alternatives'][number];

interface Column {
  readonly candidate: LayoutCandidate;
  readonly figures: Row | undefined;
}

const COMPARE_MESSAGES: Readonly<Record<string, string>> = {
  GENERATION_NOT_SUCCESSFUL: 'These layouts are not ready to compare yet.',
  NO_CANDIDATES_AVAILABLE: 'There are no layouts to compare.',
};

/**
 * Shows the generated alternatives side by side: each drawing with the planner's own figures
 * (`GET …/generation-jobs/{jobId}/compare`). It is a read-only geometric comparison. Nothing here
 * ranks the layouts as better or worse, and none is marked as approved.
 */
@Component({
  selector: 'bm-compare-alternatives',
  imports: [Button, FormAlert, Skeleton, PlanCanvas],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (job().candidates.length > 1) {
      <section class="mt-10 border-t border-border pt-6" aria-labelledby="compare-heading">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="compare-heading" class="text-2xl text-text">Compare side by side</h2>
            <p class="mt-2 max-w-2xl text-sm text-muted">
              See the same figures for every alternative next to its drawing. This compares size and
              room areas only; it does not say one layout is better or approved.
            </p>
          </div>
          @if (!comparison()) {
            <button
              bmButton
              type="button"
              variant="secondary"
              [loading]="loading()"
              (click)="load()"
            >
              Compare alternatives
            </button>
          }
        </div>
        @if (loading()) {
          <div class="mt-6"><bm-skeleton height="16rem" /></div>
        }
        @if (failure(); as message) {
          <bm-form-alert
            class="mt-6"
            tone="error"
            heading="Comparison unavailable"
            [message]="message"
          />
        }
        @if (comparison(); as result) {
          <div
            class="mt-6 grid gap-6 lg:grid-cols-3"
            role="list"
            aria-label="Alternatives side by side"
          >
            @for (column of columns(); track column.candidate.candidateId) {
              <article class="border-t border-border pt-4" role="listitem">
                <h3 class="text-lg text-text">Alternative {{ column.candidate.ordinal }}</h3>
                <div class="mt-3">
                  <bm-plan-canvas
                    [floor]="column.candidate.geometry.floors[0]"
                    [label]="'Floor plan for alternative ' + column.candidate.ordinal"
                  />
                </div>
                @if (column.figures; as f) {
                  <dl class="mt-4 divide-y divide-border text-sm">
                    <div class="flex justify-between gap-4 py-2">
                      <dt class="text-muted">Total floor area</dt>
                      <dd class="text-text tabular-nums">
                        {{ f.totalFloorAreaM2 }} m²
                        @if (largest() !== null && f.totalFloorAreaM2 === largest()) {
                          <span class="ml-2 text-muted">· largest</span>
                        }
                      </dd>
                    </div>
                    <div class="flex justify-between gap-4 py-2">
                      <dt class="text-muted">Supported area</dt>
                      <dd class="text-text tabular-nums">{{ f.supportedAreaM2 }} m²</dd>
                    </div>
                    <div class="flex justify-between gap-4 py-2">
                      <dt class="text-muted">Rooms</dt>
                      <dd class="text-text tabular-nums">{{ f.roomCount }}</dd>
                    </div>
                    <div class="flex justify-between gap-4 py-2">
                      <dt class="text-muted">Walls</dt>
                      <dd class="text-text tabular-nums">{{ f.wallCount }}</dd>
                    </div>
                    <div class="flex justify-between gap-4 py-2">
                      <dt class="text-muted">Doors and windows</dt>
                      <dd class="text-text tabular-nums">{{ f.openingCount }}</dd>
                    </div>
                  </dl>
                  <h4 class="mt-4 text-sm font-medium text-text">Room areas</h4>
                  <ul class="mt-2 divide-y divide-border text-sm">
                    @for (room of f.roomBreakdown; track room.roomType) {
                      <li class="flex justify-between gap-4 py-2">
                        <span class="text-muted">{{ room.count }} × {{ room.roomType }}</span>
                        <span class="text-text tabular-nums">{{ room.totalAreaM2 }} m²</span>
                      </li>
                    }
                  </ul>
                } @else {
                  <p class="mt-4 text-sm text-muted">
                    No figures were returned for this alternative.
                  </p>
                }
                <button
                  class="mt-4"
                  bmButton
                  type="button"
                  [disabled]="column.candidate.validation.hasBlockingIssues"
                  [loading]="selecting() === column.candidate.candidateId"
                  (click)="choose.emit(column.candidate)"
                >
                  Select this layout
                </button>
              </article>
            }
          </div>
          <p class="mt-5 text-sm text-muted">{{ result.notice }}</p>
        }
      </section>
    }
  `,
})
export class CompareAlternatives {
  readonly projectId = input.required<string>();
  readonly job = input.required<GenerationJob>();
  readonly selecting = input<string | null>(null);
  readonly choose = output<LayoutCandidate>();

  private readonly api = inject(CustomerApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly comparison = signal<AlternativeComparison | null>(null);
  protected readonly loading = signal(false);
  protected readonly failure = signal<string | null>(null);

  /** Figures are matched to drawings by alternative id; if the ids differ they are taken in order. */
  protected readonly columns = computed<Column[]>(() => {
    const rows = this.comparison()?.alternatives ?? [];
    const byId = new Map(rows.map((r) => [r.alternativeId, r]));
    const allMatch = this.job().candidates.every((c) => byId.has(c.candidateId));
    return this.job().candidates.map((candidate, i) => ({
      candidate,
      figures: allMatch ? byId.get(candidate.candidateId) : rows[i],
    }));
  });
  /** The largest total floor area, only when the alternatives actually differ. */
  protected readonly largest = computed(() => {
    const areas = (this.comparison()?.alternatives ?? []).map((r) => r.totalFloorAreaM2);
    return areas.length > 1 && Math.max(...areas) > Math.min(...areas) ? Math.max(...areas) : null;
  });

  protected load(): void {
    this.loading.set(true);
    this.failure.set(null);
    this.api
      .compareAlternatives(this.projectId(), this.job().jobId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (comparison) => {
          this.comparison.set(comparison);
          this.loading.set(false);
        },
        error: (error: AppError) => {
          this.failure.set((error.code && COMPARE_MESSAGES[error.code]) || error.message);
          this.loading.set(false);
        },
      });
  }
}
