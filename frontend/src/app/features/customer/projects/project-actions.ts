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
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { ConfirmService } from '../../../shared/ui/dialog/confirm.service';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { CustomerApi, ProjectSummary } from '../customer-api';

const GUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const EMPTY_GUID = '00000000-0000-0000-0000-000000000000';

/** The new owner's account id, as the server needs it. There is no way to look people up from here. */
export const ownerIdProblem = (value: string): string | null => {
  const id = value.trim();
  if (!GUID.test(id) || id === EMPTY_GUID)
    return 'Enter the new owner’s account ID (a code like 3f2b8c1e-…).';
  return null;
};

interface Problem {
  readonly heading: string;
  readonly message: string;
  readonly reload: boolean;
}

function lifecycleProblem(error: AppError, action: string): Problem {
  if (error.kind === 'conflict' || error.code === 'CONFLICT')
    return {
      heading: 'This changed since you opened it',
      message: 'The project was changed elsewhere. Reload to see the latest, then try again.',
      reload: true,
    };
  if (error.kind === 'not-found')
    return {
      heading: 'Project not found',
      message: 'You no longer have access to this project.',
      reload: false,
    };
  if (error.status === 422)
    return {
      heading: 'Check the details',
      message: 'The server did not accept that. Check the account ID and try again.',
      reload: false,
    };
  return { heading: `The project could not be ${action}`, message: error.message, reload: false };
}

/**
 * Archive, restore and transfer a project. Each needs the revision on screen: if the project changed
 * meanwhile the server says so and the person reloads, never an automatic retry. Transfer hands the
 * project to another account and cannot be undone by the person who gave it away.
 */
@Component({
  selector: 'bm-project-actions',
  imports: [FormsModule, Button, FormAlert],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-12 border-t border-border pt-8" aria-labelledby="project-actions-heading">
      <h2 id="project-actions-heading" class="text-xl text-text">Project actions</h2>
      @if (done(); as message) {
        <bm-form-alert class="mt-4" tone="success" [message]="message" />
      }
      @if (problem(); as p) {
        <div class="mt-4">
          <bm-form-alert tone="error" [heading]="p.heading" [message]="p.message" />
          @if (p.reload) {
            <button
              class="mt-3"
              bmButton
              size="sm"
              variant="secondary"
              type="button"
              (click)="reload.emit()"
            >
              Reload the project
            </button>
          }
        </div>
      }
      <div class="mt-5 grid gap-8 lg:grid-cols-2">
        <div>
          <h3 class="font-medium text-text">
            {{ archived() ? 'Restore this project' : 'Archive this project' }}
          </h3>
          <p class="mt-2 text-sm text-muted">
            {{
              archived()
                ? 'Restoring puts the project back in your active list, as it was.'
                : 'Archiving hides the project from your active list. Nothing is deleted, and you can restore it later.'
            }}
          </p>
          <button
            class="mt-4"
            bmButton
            variant="secondary"
            type="button"
            [loading]="busy() === 'archive'"
            [disabled]="!!busy()"
            (click)="toggleArchive()"
          >
            {{ archived() ? 'Restore project' : 'Archive project' }}
          </button>
        </div>
        <div>
          <h3 class="font-medium text-text">Transfer ownership</h3>
          <p class="mt-2 text-sm text-muted">
            Give this project to another BuildMind account. You will no longer be able to open it.
          </p>
          <label class="mt-4 block text-sm text-muted" for="new-owner"
            >New owner’s account ID</label
          >
          <input
            id="new-owner"
            class="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 font-mono text-sm text-text"
            type="text"
            autocomplete="off"
            spellcheck="false"
            [attr.aria-invalid]="touched() && !!ownerProblem() ? 'true' : null"
            aria-describedby="new-owner-help"
            [ngModel]="newOwner()"
            (ngModelChange)="newOwner.set($event); touched.set(true)"
          />
          <p
            id="new-owner-help"
            class="mt-1 text-xs"
            [class.text-danger]="touched() && !!ownerProblem()"
            [class.text-muted]="!(touched() && !!ownerProblem())"
          >
            {{
              touched() && ownerProblem()
                ? ownerProblem()
                : 'Ask the new owner for their account ID.'
            }}
          </p>
          <button
            class="mt-4"
            bmButton
            variant="danger"
            type="button"
            [loading]="busy() === 'transfer'"
            [disabled]="!!busy() || !!ownerProblem()"
            (click)="transfer()"
          >
            Transfer project
          </button>
        </div>
      </div>
    </section>
  `,
})
export class ProjectActions {
  readonly project = input.required<ProjectSummary>();
  /** The project after archive or restore. */
  readonly changed = output<ProjectSummary>();
  readonly reload = output<void>();

  private readonly api = inject(CustomerApi);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly busy = signal<'archive' | 'transfer' | null>(null);
  protected readonly problem = signal<Problem | null>(null);
  protected readonly done = signal<string | null>(null);
  protected readonly newOwner = signal('');
  protected readonly touched = signal(false);

  protected archived(): boolean {
    return this.project().status.toLowerCase() === 'archived';
  }
  protected ownerProblem(): string | null {
    return ownerIdProblem(this.newOwner());
  }

  protected async toggleArchive(): Promise<void> {
    const archive = !this.archived();
    const ok = await this.confirm.confirm({
      title: archive ? 'Archive this project?' : 'Restore this project?',
      message: archive
        ? 'It will be hidden from your active list. Nothing is deleted and you can restore it later.'
        : 'It will return to your active list.',
      confirmLabel: archive ? 'Archive' : 'Restore',
    });
    if (!ok) return;
    const { id, revision } = this.project();
    this.start('archive');
    (archive ? this.api.archiveProject(id, revision) : this.api.restoreProject(id, revision))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (project) => {
          this.busy.set(null);
          this.done.set(archive ? 'Project archived.' : 'Project restored.');
          this.changed.emit(project);
        },
        error: (error: AppError) => this.fail(error, archive ? 'archived' : 'restored'),
      });
  }

  protected async transfer(): Promise<void> {
    if (this.ownerProblem()) return;
    const ok = await this.confirm.confirm({
      title: 'Transfer this project?',
      message:
        'The project will belong to the other account and you will no longer be able to open it. You cannot undo this yourself.',
      confirmLabel: 'Transfer project',
      tone: 'danger',
    });
    if (!ok) return;
    const { id, revision } = this.project();
    this.start('transfer');
    this.api
      .transferProject(id, this.newOwner().trim(), revision)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(null);
          void this.router.navigate(['/app/projects']);
        },
        error: (error: AppError) => this.fail(error, 'transferred'),
      });
  }

  private start(kind: 'archive' | 'transfer'): void {
    this.busy.set(kind);
    this.problem.set(null);
    this.done.set(null);
  }

  private fail(error: AppError, action: string): void {
    this.busy.set(null);
    this.problem.set(lifecycleProblem(error, action));
  }
}
