import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { ErrorState } from '../../../shared/ui/states/error-state';
import { Skeleton } from '../../../shared/ui/skeleton/skeleton';
import {
  AiEditProposal,
  CustomerApi,
  EditCandidate,
  PlanRevision,
  ProjectPlan,
} from '../customer-api';
import { PlanCanvas, PlanSelection } from './plan-canvas';
import { PlanCommandPanel } from './plan-command-panel';
import { PlanEditApi } from './plan-edit-api';
import { EditFailure, editFailure } from './plan-edit-messages';
import { NeighborPolicy, PlanIntent, buildEditRequest, describeIntent } from './plan-intents';

/** The three steps every edit goes through. Nothing is applied before the last one is chosen. */
type EditStep = 'idle' | 'previewing' | 'review';

@Component({
  selector: 'bm-plan-page',
  imports: [
    FormsModule,
    RouterLink,
    Button,
    FormAlert,
    ErrorState,
    Skeleton,
    PlanCanvas,
    PlanCommandPanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="['/app/projects', id()]" class="text-sm">Back to project</a>
    <header class="mt-5 border-b border-border pb-6">
      <h1 class="text-3xl text-text">Planning layout workspace</h1>
      <p class="mt-2 max-w-3xl text-muted">
        Select a room, wall, door or window, then drag it or use the forms. Every change is
        previewed and checked by the planner first, and nothing is saved until you apply it. This is
        not an approved building drawing.
      </p>
    </header>
    <p class="sr-only" role="status" aria-live="polite">{{ status() }}</p>
    @if (loading()) {
      <div class="mt-8"><bm-skeleton height="30rem" /></div>
    } @else if (error(); as failure) {
      <div class="mt-8"><bm-error-state [error]="failure" (retry)="load()" /></div>
    } @else if (plan(); as item) {
      <div class="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <section>
          <div class="flex flex-wrap justify-between gap-4">
            <h2 class="text-xl text-text">
              {{ candidate() ? 'Before and after' : 'Current floor plan' }}
            </h2>
            <div class="flex gap-3">
              <button class="text-sm" type="button" (click)="zoom.set(Math.max(50, zoom() - 25))">
                Zoom out
              </button>
              <button class="text-sm" type="button" (click)="zoom.set(Math.min(200, zoom() + 25))">
                Zoom in
              </button>
            </div>
          </div>
          <div class="mt-5 grid gap-5" [class.lg:grid-cols-2]="candidate()">
            <div>
              <p class="mb-2 text-sm text-muted">Saved revision {{ item.versionNumber }}</p>
              <bm-plan-canvas
                [floor]="floor()"
                label="Saved plan"
                [selection]="selection()"
                [editable]="step() === 'idle'"
                [neighborPolicy]="neighborPolicy()"
                [zoom]="zoom()"
                (selectionChange)="select($event)"
                (intent)="submit(item, $event)"
              />
            </div>
            @if (candidate(); as preview) {
              <div>
                <p class="mb-2 text-sm text-muted">Preview · not saved</p>
                <bm-plan-canvas
                  [floor]="preview.candidateGeometry.floors[0]"
                  label="Preview of the change"
                  [zoom]="zoom()"
                />
              </div>
            }
          </div>
          <p class="mt-3 text-sm text-muted">
            Drag a room to move it, drag a corner handle to resize it, drag a wall end to reshape
            the wall, or drag a door or window along its wall. With a room focused, the arrow keys
            move it by 10 cm (1 m with Shift). The forms offer every change without dragging.
          </p>
        </section>
        <aside class="border-l border-border pl-6">
          <h2 class="text-xl text-text">Plan properties</h2>
          <dl class="mt-5 divide-y divide-border text-sm">
            <div class="pb-3">
              <dt class="text-muted">Revision</dt>
              <dd class="mt-1 text-text">{{ item.versionNumber }}</dd>
            </div>
            <div class="py-3">
              <dt class="text-muted">Validation</dt>
              <dd class="mt-1 text-text">
                {{ item.validation.geometryValid ? 'Geometry valid' : 'Geometry invalid' }} ·
                {{
                  item.validation.requirementsMatch ? 'Requirements match' : 'Requirements mismatch'
                }}
              </dd>
            </div>
            <div class="py-3">
              <dt class="text-muted">Selection</dt>
              <dd class="mt-1 text-text">{{ selectedLabel() || 'Select something to edit it' }}</dd>
            </div>
          </dl>

          @if (failure(); as problem) {
            <div class="mt-5">
              <bm-form-alert tone="error" [heading]="problem.heading" [message]="problem.message" />
              @if (problem.reloadable) {
                <button
                  class="mt-3"
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  (click)="reload()"
                >
                  Reload the plan
                </button>
              }
            </div>
          }

          @if (candidate(); as preview) {
            <section class="mt-6 border-t border-border pt-5" aria-labelledby="preview-heading">
              <h3 id="preview-heading" class="font-medium text-text">Review this change</h3>
              <p class="mt-2 text-sm text-text">{{ summary() }}</p>
              <ol class="mt-3 space-y-1 text-sm text-muted">
                <li>1. Previewed by the planner</li>
                <li>
                  2. Checked:
                  {{ preview.validation.geometryValid ? 'geometry valid' : 'geometry invalid' }},
                  {{
                    preview.validation.requirementsMatch
                      ? 'requirements match'
                      : 'requirements do not match'
                  }}
                </li>
                <li>3. Your decision: apply or reject</li>
              </ol>
              @if (preview.validation.hasBlockingIssues) {
                <p class="mt-3 text-sm text-danger">
                  The planner found blocking problems, so this change cannot be applied.
                </p>
              }
              @if (hasEditWarnings(preview.validation)) {
                <label class="mt-3 flex items-start gap-3 text-sm text-muted"
                  ><input
                    class="mt-1"
                    type="checkbox"
                    aria-label="Acknowledge edit warnings"
                    [ngModel]="editWarningsAcknowledged()"
                    (ngModelChange)="editWarningsAcknowledged.set($event)"
                  /><span
                    >I understand this edit uses unverified regulatory evidence and remains
                    preliminary.</span
                  ></label
                >
              }
              <div class="mt-4 flex flex-wrap gap-3">
                <button
                  bmButton
                  type="button"
                  [disabled]="
                    preview.validation.hasBlockingIssues ||
                    (hasEditWarnings(preview.validation) && !editWarningsAcknowledged())
                  "
                  [loading]="applying()"
                  (click)="apply(item, preview)"
                >
                  Apply this change
                </button>
                <button
                  bmButton
                  type="button"
                  variant="secondary"
                  [loading]="rejecting()"
                  (click)="reject(item, preview)"
                >
                  Reject
                </button>
              </div>
            </section>
          } @else {
            <section class="mt-6 border-t border-border pt-5">
              <h3 class="font-medium text-text">Edit the plan</h3>
              @if (step() === 'previewing') {
                <p class="mt-2 text-sm text-muted" role="status">
                  Asking the planner to preview: {{ summary() }}…
                </p>
              }
              <div class="mt-4">
                <bm-plan-command-panel
                  [floor]="floor()"
                  [selection]="selection()"
                  [disabled]="step() !== 'idle'"
                  [(neighborPolicy)]="neighborPolicy"
                  (intent)="submit(item, $event)"
                />
              </div>
            </section>
          }

          <div class="mt-7 border-t border-border pt-5">
            <h3 class="font-medium text-text">Instruction refinement</h3>
            <p class="mt-2 text-sm text-muted">
              Describe one supported room-resize change. The server proposes and validates a
              candidate; it never applies automatically.
            </p>
            <textarea
              class="mt-3 min-h-24 w-full rounded-md border border-border bg-surface p-3 text-sm text-text"
              maxlength="1000"
              aria-label="Plan refinement instruction"
              [(ngModel)]="instruction"
            ></textarea
            ><button
              class="mt-3"
              bmButton
              type="button"
              variant="secondary"
              [disabled]="!instruction.trim()"
              [loading]="proposing()"
              (click)="propose(item)"
            >
              Propose refinement
            </button>
            @if (aiProposal(); as proposal) {
              <div class="mt-4 border-l-2 border-accent pl-3">
                <p class="text-sm text-text">
                  {{ proposal.proposedCommand.commandType }} · target
                  {{ proposal.proposedCommand.targetId }}
                </p>
                <p class="mt-1 text-sm text-muted">
                  Source: {{ proposal.proposalSource }}. {{ proposal.notice }}
                </p>
                @if (proposal.candidate.validation.hasBlockingIssues) {
                  <p class="mt-2 text-sm text-danger">
                    Blocking validation issues prevent applying this proposal.
                  </p>
                }
                @if (hasEditWarnings(proposal.candidate.validation)) {
                  <label class="mt-3 flex items-start gap-3 text-sm text-muted"
                    ><input
                      class="mt-1"
                      type="checkbox"
                      aria-label="Acknowledge proposal warnings"
                      [ngModel]="editWarningsAcknowledged()"
                      (ngModelChange)="editWarningsAcknowledged.set($event)"
                    /><span
                      >I understand this proposal uses unverified regulatory evidence and remains
                      preliminary.</span
                    ></label
                  >
                }
                <div class="mt-3 flex gap-3">
                  <button
                    bmButton
                    size="sm"
                    type="button"
                    [disabled]="
                      proposal.candidate.validation.hasBlockingIssues ||
                      (hasEditWarnings(proposal.candidate.validation) &&
                        !editWarningsAcknowledged())
                    "
                    [loading]="applying()"
                    (click)="applyAi(item, proposal)"
                  >
                    Apply proposal</button
                  ><button
                    bmButton
                    size="sm"
                    variant="secondary"
                    type="button"
                    [loading]="rejecting()"
                    (click)="rejectAi(item, proposal)"
                  >
                    Reject
                  </button>
                </div>
              </div>
            }
          </div>
          <div class="mt-7 border-t border-border pt-5">
            <h3 class="font-medium text-text">Revision history</h3>
            <ol class="mt-3 divide-y divide-border">
              @for (revision of revisions(); track revision.revisionId) {
                <li class="py-3 text-sm">
                  <div class="flex justify-between gap-3">
                    <span class="text-text">Version {{ revision.versionNumber }}</span
                    ><span class="text-muted">{{ revision.changeSummary || 'No summary' }}</span>
                  </div>
                  @if (revision.revisionId !== item.revisionId) {
                    <button type="button" class="mt-2 text-sm" (click)="revert(item, revision)">
                      Revert to this version
                    </button>
                  }
                </li>
              }
            </ol>
          </div>
          <div class="mt-6 border-t border-border pt-5">
            <h3 class="font-medium text-text">Planning confirmation</h3>
            <p class="mt-2 text-sm text-muted">
              Confirmation records the exact revision and geometry hash. It is not professional
              approval.
            </p>
            @if (confirmationId()) {
              <bm-form-alert
                class="mt-3"
                tone="success"
                message="This exact plan revision is confirmed."
              /><button
                class="mt-3"
                bmButton
                type="button"
                [loading]="creatingReport()"
                (click)="createReport(item)"
              >
                Create preliminary PDF report
              </button>
            } @else {
              @if (hasConfirmationWarnings(item)) {
                <label class="mt-4 flex items-start gap-3 text-sm text-muted"
                  ><input
                    class="mt-1"
                    type="checkbox"
                    [ngModel]="warningsAcknowledged()"
                    (ngModelChange)="warningsAcknowledged.set($event)"
                  /><span
                    >I understand that regulatory evidence is not verified and this remains a
                    preliminary planning layout, not an approval.</span
                  ></label
                >
              }
              <button
                class="mt-3"
                bmButton
                type="button"
                [disabled]="
                  item.validation.hasBlockingIssues ||
                  (hasConfirmationWarnings(item) && !warningsAcknowledged())
                "
                [loading]="confirming()"
                (click)="confirm(item)"
              >
                Confirm this revision
              </button>
            }
          </div>
        </aside>
      </div>
    }
  `,
})
export class PlanPage {
  readonly id = input.required<string>();
  readonly planId = input.required<string>();
  protected readonly Math = Math;
  private readonly api = inject(CustomerApi);
  private readonly edits = inject(PlanEditApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  protected readonly plan = signal<ProjectPlan | null>(null);
  protected readonly candidate = signal<EditCandidate | null>(null);
  protected readonly aiProposal = signal<AiEditProposal | null>(null);
  protected readonly revisions = signal<readonly PlanRevision[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<AppError | null>(null);
  protected readonly zoom = signal(100);
  protected readonly selection = signal<PlanSelection | null>(null);
  protected readonly neighborPolicy = signal<NeighborPolicy>('reject');
  protected readonly step = signal<EditStep>('idle');
  protected readonly summary = signal('');
  protected readonly status = signal('');
  protected readonly failure = signal<EditFailure | null>(null);
  protected readonly proposing = signal(false);
  protected readonly applying = signal(false);
  protected readonly rejecting = signal(false);
  protected readonly confirming = signal(false);
  protected readonly creatingReport = signal(false);
  protected readonly confirmationId = signal<string | null>(null);
  protected readonly warningsAcknowledged = signal(false);
  protected readonly editWarningsAcknowledged = signal(false);
  protected instruction = '';

  protected readonly floor = computed(() => this.plan()?.geometry.floors[0]);
  protected readonly selectedLabel = computed(() => {
    const s = this.selection();
    const floor = this.floor();
    if (!s || !floor) return '';
    if (s.kind === 'room') return floor.rooms.find((r) => r.id === s.id)?.name ?? '';
    if (s.kind === 'wall') return 'Wall';
    const o = floor.openings.find((x) => x.id === s.id);
    return o ? (o.type === 'window' ? 'Window' : 'Door') : '';
  });

  constructor() {
    queueMicrotask(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getPlan(this.id(), this.planId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plan) => {
          this.plan.set(plan);
          this.confirmationId.set(plan.confirmation?.confirmationId ?? null);
          this.warningsAcknowledged.set(false);
          this.editWarningsAcknowledged.set(false);
          this.dropStaleSelection(plan);
          this.loading.set(false);
          this.api
            .listPlanVersions(this.id(), this.planId())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({ next: (revisions) => this.revisions.set(revisions) });
        },
        error: (error: AppError) => {
          this.error.set(error);
          this.loading.set(false);
        },
      });
  }

  /** Reload after "This changed since you opened it": throws away any preview made on the old plan. */
  protected reload(): void {
    this.candidate.set(null);
    this.aiProposal.set(null);
    this.failure.set(null);
    this.step.set('idle');
    this.load();
  }

  private dropStaleSelection(plan: ProjectPlan): void {
    const s = this.selection();
    const f = plan.geometry.floors[0];
    if (!s || !f) return;
    const list = s.kind === 'room' ? f.rooms : s.kind === 'wall' ? f.walls : f.openings;
    if (!list.some((x) => x.id === s.id)) this.selection.set(null);
  }

  protected select(selection: PlanSelection | null): void {
    if (this.step() === 'idle') this.selection.set(selection);
  }

  /**
   * Step 1: ask the planner to preview the change as a candidate. The plan on screen is not touched.
   * The request is checked against the edit contract before it is sent.
   */
  protected submit(plan: ProjectPlan, intent: PlanIntent): void {
    const floor = plan.geometry.floors[0];
    if (!floor || this.step() !== 'idle') return;
    this.step.set('previewing');
    this.failure.set(null);
    this.editWarningsAcknowledged.set(false);
    this.summary.set(describeIntent(intent, floor));
    this.status.set(`Previewing: ${this.summary()}`);
    this.edits
      .createCandidate(this.id(), buildEditRequest(plan, floor.id, intent))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (candidate) => {
          this.candidate.set(candidate);
          this.step.set('review');
          this.status.set(
            candidate.validation.hasBlockingIssues
              ? 'Preview ready. It has blocking problems and cannot be applied.'
              : 'Preview ready. Review it, then apply or reject.',
          );
        },
        error: (error: AppError) => {
          this.step.set('idle');
          this.failure.set(editFailure(error));
          this.status.set('The change could not be previewed.');
        },
      });
  }

  /** Step 3a: the person explicitly applies the previewed change. */
  protected apply(plan: ProjectPlan, candidate: EditCandidate): void {
    this.applying.set(true);
    this.failure.set(null);
    this.api
      .applyEditCandidate(
        this.id(),
        plan.planId,
        candidate.candidateId,
        this.editWarningsAcknowledged(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.candidate.set(null);
          this.step.set('idle');
          this.editWarningsAcknowledged.set(false);
          this.applying.set(false);
          this.status.set('Change applied. A new revision was saved.');
          this.load();
        },
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The change could not be applied'));
          this.applying.set(false);
        },
      });
  }

  /** Step 3b: the person explicitly rejects it. Nothing was saved. */
  protected reject(plan: ProjectPlan, candidate: EditCandidate): void {
    this.rejecting.set(true);
    this.failure.set(null);
    this.api
      .rejectEditCandidate(this.id(), plan.planId, candidate.candidateId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.candidate.set(null);
          this.step.set('idle');
          this.editWarningsAcknowledged.set(false);
          this.rejecting.set(false);
          this.status.set('Change rejected. The plan is unchanged.');
        },
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The change could not be rejected'));
          this.rejecting.set(false);
        },
      });
  }

  protected propose(plan: ProjectPlan): void {
    this.proposing.set(true);
    this.editWarningsAcknowledged.set(false);
    this.failure.set(null);
    this.api
      .proposeAiEdit(this.id(), plan.planId, plan.revisionId, this.instruction.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (p) => {
          this.aiProposal.set(p);
          this.proposing.set(false);
        },
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The proposal could not be made'));
          this.proposing.set(false);
        },
      });
  }

  protected applyAi(plan: ProjectPlan, proposal: AiEditProposal): void {
    this.applying.set(true);
    this.api
      .applyEditCandidate(
        this.id(),
        plan.planId,
        proposal.candidate.candidateId,
        this.editWarningsAcknowledged(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.aiProposal.set(null);
          this.editWarningsAcknowledged.set(false);
          this.instruction = '';
          this.applying.set(false);
          this.load();
        },
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The proposal could not be applied'));
          this.applying.set(false);
        },
      });
  }

  protected rejectAi(plan: ProjectPlan, proposal: AiEditProposal): void {
    this.rejecting.set(true);
    this.api
      .rejectEditCandidate(this.id(), plan.planId, proposal.candidate.candidateId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.aiProposal.set(null);
          this.editWarningsAcknowledged.set(false);
          this.rejecting.set(false);
        },
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The proposal could not be rejected'));
          this.rejecting.set(false);
        },
      });
  }

  protected hasEditWarnings(validation: {
    regulatoryEvidenceStatus: string;
    requirementsMatch: boolean;
  }): boolean {
    return (
      validation.regulatoryEvidenceStatus.toUpperCase() !== 'VERIFIED' ||
      !validation.requirementsMatch
    );
  }

  protected hasConfirmationWarnings(plan: ProjectPlan): boolean {
    return (
      plan.validation.regulatoryEvidenceStatus.toUpperCase() !== 'VERIFIED' ||
      !plan.validation.requirementsMatch
    );
  }

  protected confirm(plan: ProjectPlan): void {
    this.confirming.set(true);
    this.failure.set(null);
    this.api
      .confirmPlan(this.id(), plan, this.warningsAcknowledged())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (confirmation) => {
          this.confirmationId.set(confirmation.confirmationId);
          this.confirming.set(false);
        },
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The plan could not be confirmed'));
          this.confirming.set(false);
        },
      });
  }

  protected createReport(plan: ProjectPlan): void {
    const confirmationId = this.confirmationId();
    if (!confirmationId) return;
    this.creatingReport.set(true);
    this.failure.set(null);
    this.api
      .createReport(this.id(), plan, confirmationId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigate(['/app/projects', this.id(), 'reports']),
        error: (error: AppError) => {
          this.failure.set(editFailure(error, 'The report could not be created'));
          this.creatingReport.set(false);
        },
      });
  }

  protected revert(plan: ProjectPlan, revision: PlanRevision): void {
    this.api
      .revertPlan(this.id(), plan.planId, plan.revisionId, revision.revisionId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.load(),
        error: (error: AppError) =>
          this.failure.set(editFailure(error, 'The revision could not be restored')),
      });
  }
}
