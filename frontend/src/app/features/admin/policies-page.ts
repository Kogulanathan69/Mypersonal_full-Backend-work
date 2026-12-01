import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Button } from '../../shared/ui/button/button';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi, AdminPolicy } from './admin-api';
import { AdminFailure } from './admin-failure';
import { createLoader } from './loader';
import { PolicyDialog, PolicyDialogResult } from './policy-dialog';
import { prettyJson } from './proposal-review-dialog';

/** System policies as key and JSON value. Edits send the version the admin saw. */
@Component({
  selector: 'bm-admin-policies',
  imports: [AdminFailure, Button, EmptyState, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div>
        <h1 class="text-3xl leading-tight font-semibold text-text">Policies</h1>
        <p class="mt-2 text-muted">
          System policy values. Staff can propose changes; admins can edit them directly.
        </p>
      </div>
      <button bmButton type="button" [disabled]="busy()" (click)="edit()">Add a policy</button>
    </header>

    <bm-admin-failure class="mt-6 block" [error]="failure()" (reload)="reload()" />

    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as policies) {
        @if (policies.length === 0) {
          <bm-empty-state title="No policies yet" message="Add the first one." icon="settings" />
        } @else {
          <ul class="flex flex-col gap-4">
            @for (p of policies; track p.key) {
              <li class="surface-card p-5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 class="text-lg font-semibold text-text">{{ p.key }}</h2>
                    <p class="text-xs text-muted">
                      Version {{ p.version }} · updated {{ p.updatedAtUtc.slice(0, 10) }}
                    </p>
                  </div>
                  <button
                    bmButton
                    size="sm"
                    variant="secondary"
                    type="button"
                    [disabled]="busy()"
                    [attr.aria-label]="'Edit policy ' + p.key"
                    (click)="edit(p)"
                  >
                    Edit
                  </button>
                </div>
                <pre
                  class="mt-3 max-h-40 overflow-auto rounded-md bg-surface-raised p-3 text-xs text-text"
                  >{{ pretty(p.valueJson) }}</pre>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class AdminPoliciesPage implements OnInit {
  private readonly admin = inject(AdminApi);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);

  protected readonly pretty = prettyJson;
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() => this.admin.policies());

  ngOnInit(): void {
    this.view.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async edit(policy?: AdminPolicy): Promise<void> {
    const ref = this.dialog.open<PolicyDialogResult, { policy?: AdminPolicy }>(PolicyDialog, {
      data: { policy },
      ariaLabelledBy: 'policy-dialog-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const result = await firstValueFrom(ref.closed);
    if (!result || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.admin
      .setPolicy(result.key, result.value, result.expectedVersion)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success(`Policy ${result.key} saved`);
          this.view.load();
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
  }
}
