import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { CustomerApi, Feasibility } from '../customer-api';

interface StatusWording {
  readonly label: string;
  readonly detail: string;
}

/** Plain wording for the four statuses on develop. None of them says a layout is approved. */
const STATUS: Readonly<Record<string, StatusWording>> = {
  FEASIBLE: {
    label: 'Looks large enough',
    detail: 'The buildable area is at least the area your requested rooms need.',
  },
  INFEASIBLE: {
    label: 'Looks too small',
    detail:
      'The buildable area is smaller than the area your requested rooms need. Fewer or smaller rooms may help.',
  },
  NEEDS_REVIEW: {
    label: 'Needs a closer look',
    detail: 'The check could not reach a clear answer. Review the notes below.',
  },
  UNSUPPORTED: {
    label: 'Cannot be checked yet',
    detail: 'This kind of plot or requirement is not supported by the area check.',
  },
};

const FAILURES: Readonly<Record<string, { heading: string; message: string; reload?: boolean }>> = {
  GENERATION_POLICY_UNAVAILABLE: {
    heading: 'The area check is not available yet',
    message:
      'The planner has no sizing policy configured, so it cannot estimate anything. Nothing was guessed.',
  },
  STALE_INPUT_REVISIONS: {
    heading: 'This changed since you opened it',
    message: 'Your land or requirements changed. Reload to check the latest.',
    reload: true,
  },
  LAND_REVISION_MISSING: {
    heading: 'Confirm your land first',
    message: 'The check needs a confirmed land boundary.',
  },
  REQUIREMENTS_REVISION_MISSING: {
    heading: 'Save your requirements first',
    message: 'The check needs a saved requirements revision.',
  },
};

const area = (value: number | null): string => (value === null ? 'Not checked' : `${value} m²`);

/**
 * A quick pre-design estimate: is the plot, after setbacks, big enough for the rooms asked for? It is
 * read-only (nothing is saved) and not a plan or an approval.
 */
@Component({
  selector: 'bm-feasibility-card',
  imports: [Button, FormAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-8 border-b border-border pb-8" aria-labelledby="feasibility-heading">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="feasibility-heading" class="text-lg text-text">Area feasibility</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted">
            A quick estimate of whether your land, after setbacks, is large enough for the rooms you
            asked for. Nothing is saved, and this is not a plan or an approval.
          </p>
        </div>
        <button bmButton type="button" variant="secondary" [loading]="loading()" (click)="check()">
          {{ result() ? 'Check again' : 'Check area feasibility' }}
        </button>
      </div>
      @if (failure(); as problem) {
        <div class="mt-5">
          <bm-form-alert tone="error" [heading]="problem.heading" [message]="problem.message" />
          @if (problem.reload) {
            <button
              class="mt-3"
              bmButton
              size="sm"
              variant="secondary"
              type="button"
              (click)="reload.emit()"
            >
              Reload land and requirements
            </button>
          }
        </div>
      }
      @if (result(); as r) {
        <div class="mt-6" role="status" aria-live="polite">
          <p class="text-xl text-text">{{ wording(r.status).label }}</p>
          <p class="mt-1 text-sm text-muted">{{ wording(r.status).detail }}</p>
          <dl class="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
            <div>
              <dt class="text-muted">Land area</dt>
              <dd class="mt-1 text-text tabular-nums">{{ area(r.landAreaM2) }}</dd>
            </div>
            <div>
              <dt class="text-muted">Buildable area after setbacks</dt>
              <dd class="mt-1 text-text tabular-nums">{{ area(r.buildableAreaM2) }}</dd>
            </div>
            <div>
              <dt class="text-muted">Area your rooms need</dt>
              <dd class="mt-1 text-text tabular-nums">{{ area(r.requiredAreaM2) }}</dd>
            </div>
          </dl>
          @if (r.regulatoryEvidenceStatus.toUpperCase() !== 'VERIFIED') {
            <p class="mt-4 text-sm text-muted">
              The setbacks used here are not verified against official regulations.
            </p>
          }
          @if (r.diagnostics.length) {
            <ul class="mt-4 space-y-1 text-sm text-muted">
              @for (d of r.diagnostics; track d.code) {
                <li>{{ d.message }}</li>
              }
            </ul>
          }
          <p class="mt-4 text-sm text-muted">{{ r.notice }}</p>
        </div>
      }
    </section>
  `,
})
export class FeasibilityCard {
  readonly projectId = input.required<string>();
  readonly landRevisionId = input.required<string>();
  readonly requirementsRevisionId = input.required<string>();
  readonly reload = output<void>();

  private readonly api = inject(CustomerApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly loading = signal(false);
  protected readonly result = signal<Feasibility | null>(null);
  protected readonly failure = signal<{
    heading: string;
    message: string;
    reload?: boolean;
  } | null>(null);
  protected readonly area = area;

  protected wording(status: string): StatusWording {
    return STATUS[status] ?? { label: 'Estimate returned', detail: status };
  }

  protected check(): void {
    this.loading.set(true);
    this.failure.set(null);
    this.api
      .assessFeasibility(this.projectId(), {
        landRevisionId: this.landRevisionId(),
        requirementsRevisionId: this.requirementsRevisionId(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.result.set(result);
          this.loading.set(false);
        },
        error: (error: AppError) => {
          this.loading.set(false);
          this.result.set(null);
          this.failure.set(
            (error.code && FAILURES[error.code]) ||
              (error.kind === 'conflict'
                ? FAILURES['STALE_INPUT_REVISIONS']!
                : { heading: 'The area check did not complete', message: error.message }),
          );
        },
      });
  }
}
