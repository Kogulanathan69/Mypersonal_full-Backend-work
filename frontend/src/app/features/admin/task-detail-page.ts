import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi } from './admin-api';
import { AdminFailure } from './admin-failure';
import { createLoader } from './loader';
import { TaskStatus, nextStatuses, taskLabel, taskTone } from './task-status';

/** Moving a task to these statuses needs a written note (escalation) or is an admin decision (cancel). */
const NEEDS_NOTE: readonly TaskStatus[] = ['ESCALATED', 'CANCELLED'];

/** One task: details, notes and status changes. Every change sends the version the admin saw. */
@Component({
  selector: 'bm-admin-task-detail',
  imports: [RouterLink, AdminFailure, Badge, Button, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text-sm"><a routerLink="/admin/tasks">← All tasks</a></p>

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
                  [variant]="s === 'CANCELLED' ? 'danger' : 'secondary'"
                  [disabled]="busy()"
                  (click)="move(t.taskId, t.version, s)"
                >
                  {{ s === 'CANCELLED' ? 'Cancel task' : 'Move to ' + label(s).toLowerCase() }}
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
      </section>
    }
  `,
})
export class AdminTaskDetailPage implements OnInit {
  /** Route parameter `:taskId`. */
  readonly taskId = input.required<string>();
  private readonly admin = inject(AdminApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly label = taskLabel;
  protected readonly tone = taskTone;
  protected readonly next = nextStatuses;
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() => this.admin.task(this.taskId()));

  ngOnInit(): void {
    this.view.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async move(taskId: string, version: number, status: TaskStatus): Promise<void> {
    let note: string | undefined;
    if (NEEDS_NOTE.includes(status)) {
      const reason = await this.confirm.confirmWithReason({
        title: status === 'CANCELLED' ? 'Cancel this task?' : 'Escalate this task?',
        message:
          status === 'CANCELLED'
            ? 'A cancelled task cannot be reopened.'
            : 'Explain why this task needs attention. The note is kept with the task.',
        confirmLabel: status === 'CANCELLED' ? 'Cancel task' : 'Escalate',
        tone: status === 'CANCELLED' ? 'danger' : 'default',
        reason: { label: status === 'CANCELLED' ? 'Reason' : 'Why is it escalated?', minLength: 5 },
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
    this.admin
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
}
