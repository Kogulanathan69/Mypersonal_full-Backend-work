import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { createSubmitState } from '../../shared/forms/submit-state';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminFailure } from '../admin/admin-failure';
import { createLoader } from '../admin/loader';
import { TaskStatus, nextStatuses, taskLabel, taskTone } from '../admin/task-status';
import { ProjectReview, StaffApi } from './staff-api';

const ACTIVE = ['OPEN', 'IN_PROGRESS', 'ESCALATED'];

/** One assigned task: notes, status changes (staff cannot cancel) and a read-only project review. */
@Component({
  selector: 'bm-staff-task-detail',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AdminFailure,
    Badge,
    BmInput,
    Button,
    ErrorState,
    FormField,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text-sm"><a routerLink="/staff/tasks">← Your tasks</a></p>

    @if (view.error(); as loadError) {
      <bm-error-state class="mt-6" [error]="loadError" (retry)="view.load()" />
    } @else if (view.loading() && !view.data()) {
      <bm-skeleton class="mt-6 block" [lines]="6" />
    } @else if (view.data(); as d) {
      @let t = d.task;
      <header
        class="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6"
      >
        <div>
          <h1 class="text-3xl leading-tight font-semibold text-text">{{ t.title }}</h1>
          <p class="mt-1 text-sm text-muted">
            {{ t.module }} · version {{ t.version }} · updated {{ t.updatedAtUtc.slice(0, 10) }}
          </p>
        </div>
        <bm-badge [tone]="tone(t.status)">{{ label(t.status) }}</bm-badge>
      </header>

      @if (t.description) {
        <p class="mt-4 text-text">{{ t.description }}</p>
      }

      <bm-admin-failure class="mt-6 block" [error]="failure()" (reload)="reload()" />

      <section class="mt-8" aria-labelledby="status-heading">
        <h2 id="status-heading" class="text-lg font-semibold text-text">Change status</h2>
        @if (next(t.status).length === 0) {
          <p class="mt-2 text-sm text-muted">
            This task is {{ label(t.status).toLowerCase() }} and cannot change.
          </p>
        } @else {
          <ul class="mt-3 flex flex-wrap gap-3">
            @for (s of next(t.status); track s) {
              <li>
                <button
                  bmButton
                  type="button"
                  variant="secondary"
                  [disabled]="busy()"
                  (click)="move(t.taskId, t.version, s)"
                >
                  Move to {{ label(s).toLowerCase() }}
                </button>
              </li>
            }
          </ul>
        }
      </section>

      <section class="mt-8" aria-labelledby="notes-heading">
        <h2 id="notes-heading" class="text-lg font-semibold text-text">Notes</h2>
        @if (d.notes.length === 0) {
          <p class="mt-2 text-sm text-muted">No notes yet.</p>
        } @else {
          <ul class="mt-3 divide-y divide-border border-y border-border">
            @for (n of d.notes; track n.noteId) {
              <li class="py-3">
                <p class="text-text">{{ n.body }}</p>
                <p class="text-xs text-muted">
                  {{ n.kind }} · {{ n.createdAtUtc.slice(0, 16).replace('T', ' ') }}
                </p>
              </li>
            }
          </ul>
        }
        <bm-admin-failure
          class="mt-4 block"
          heading="The note was not added"
          [error]="noteSubmit$.error()"
          (reload)="noteSubmit$.reset()"
        />
        <form [formGroup]="noteForm" (ngSubmit)="addNote()" novalidate class="mt-4 max-w-xl">
          <bm-form-field label="Add a note" [control]="noteForm.controls.body" [required]="true">
            <textarea bmInput rows="3" maxlength="2000" formControlName="body"></textarea>
          </bm-form-field>
          <button bmButton class="mt-3" type="submit" [loading]="noteSubmit$.pending()">
            Add note
          </button>
        </form>
      </section>

      @if (t.projectId && active(t.status)) {
        <section class="mt-8" aria-labelledby="review-heading">
          <h2 id="review-heading" class="text-lg font-semibold text-text">Project review</h2>
          <p class="mt-1 text-sm text-muted">
            A read-only summary of the linked project. Say why you need it; the purpose is recorded
            in the audit log.
          </p>
          <bm-admin-failure
            class="mt-4 block"
            heading="The project review was not shown"
            [error]="reviewSubmit$.error()"
            (reload)="reviewSubmit$.reset()"
          />
          <form
            [formGroup]="reviewForm"
            (ngSubmit)="review(t.taskId)"
            novalidate
            class="mt-4 max-w-xl"
          >
            <bm-form-field
              label="Purpose"
              [control]="reviewForm.controls.purpose"
              [required]="true"
            >
              <input bmInput type="text" formControlName="purpose" autocomplete="off" />
            </bm-form-field>
            <button bmButton class="mt-3" type="submit" [loading]="reviewSubmit$.pending()">
              Show project summary
            </button>
          </form>
          @if (project(); as p) {
            <dl class="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
              <dt class="text-muted">Project</dt>
              <dd class="text-text">{{ p.name }}</dd>
              <dt class="text-muted">Status</dt>
              <dd class="text-text">{{ p.status }}</dd>
              <dt class="text-muted">Surveys</dt>
              <dd class="text-text">{{ p.surveys.length }}</dd>
              <dt class="text-muted">Land details</dt>
              <dd class="text-text">{{ p.hasLand ? 'Provided' : 'Not provided' }}</dd>
              <dt class="text-muted">Requirements</dt>
              <dd class="text-text">{{ p.hasRequirements ? 'Provided' : 'Not provided' }}</dd>
              <dt class="text-muted">Plans</dt>
              <dd class="text-text">{{ p.planCount }}</dd>
              <dt class="text-muted">Reports</dt>
              <dd class="text-text">{{ p.reportCount }}</dd>
            </dl>
          }
        </section>
      }
    }
  `,
})
export class StaffTaskDetailPage implements OnInit {
  /** Route parameter `:taskId`. */
  readonly taskId = input.required<string>();
  private readonly api = inject(StaffApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly label = taskLabel;
  protected readonly tone = taskTone;
  /** Staff cannot cancel a task: that is an admin decision. */
  protected readonly next = (status: string): readonly TaskStatus[] =>
    nextStatuses(status).filter((s) => s !== 'CANCELLED');
  protected readonly active = (status: string): boolean => ACTIVE.includes(status);

  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly project = signal<ProjectReview | null>(null);
  protected readonly view = createLoader(() => this.api.task(this.taskId()));

  protected readonly noteForm = this.fb.group({
    body: ['', [Validators.required, Validators.maxLength(2000)]],
  });
  protected readonly noteSubmit$ = createSubmitState();
  protected readonly reviewForm = this.fb.group({
    purpose: ['', [Validators.required, Validators.maxLength(500)]],
  });
  protected readonly reviewSubmit$ = createSubmitState();

  ngOnInit(): void {
    this.view.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async move(taskId: string, version: number, status: TaskStatus): Promise<void> {
    let note: string | undefined;
    if (status === 'ESCALATED') {
      const reason = await this.confirm.confirmWithReason({
        title: 'Escalate this task?',
        message: 'Explain why this task needs attention. The note is kept with the task.',
        confirmLabel: 'Escalate',
        reason: { label: 'Why is it escalated?', minLength: 5 },
      });
      if (reason === null) return;
      note = reason;
    } else if (status === 'DONE') {
      const ok = await this.confirm.confirm({
        title: 'Mark this task done?',
        message: 'A finished task cannot be reopened.',
        confirmLabel: 'Mark done',
      });
      if (!ok) return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.api
      .moveTask(taskId, status, version, note)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success(`Task is now ${taskLabel(status).toLowerCase()}`);
          this.view.load();
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
  }

  protected addNote(): void {
    this.noteForm.markAllAsTouched();
    if (this.noteForm.invalid) return;
    this.noteSubmit$.run(
      () => this.api.addNote(this.taskId(), this.noteForm.getRawValue().body.trim()),
      () => {
        this.noteForm.reset({ body: '' });
        this.toast.success('Note added');
        this.view.load();
      },
    );
  }

  protected review(taskId: string): void {
    this.reviewForm.markAllAsTouched();
    if (this.reviewForm.invalid) return;
    this.reviewSubmit$.run(
      () => this.api.reviewProject(taskId, this.reviewForm.getRawValue().purpose.trim()),
      (project) => this.project.set(project),
    );
  }
}
