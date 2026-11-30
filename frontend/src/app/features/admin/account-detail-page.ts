import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { toAppError } from '../../core/http/error-mapping';
import { ToastService } from '../../core/feedback/toast.service';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { FormAlert } from '../../shared/ui/form-alert/form-alert';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi, GrantableRole } from './admin-api';
import { EntitlementGrant } from './entitlement-grant';
import { createLoader } from './loader';

const GRANTABLE: readonly { role: GrantableRole; label: string; hint: string }[] = [
  { role: 'ADMIN', label: 'Administrator', hint: 'Full access to every admin screen.' },
  { role: 'ARCHITECT', label: 'Architect', hint: 'Can use the architect portal when verified.' },
];

/** One account: profile, counts, suspend or activate, and role grants. */
@Component({
  selector: 'bm-admin-account-detail',
  imports: [RouterLink, Badge, Button, EntitlementGrant, ErrorState, FormAlert, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text-sm"><a routerLink="/admin/accounts">← All accounts</a></p>

    @if (view.error(); as failure) {
      <bm-error-state class="mt-6" [error]="failure" (retry)="view.load()" />
    } @else if (view.loading() && !view.data()) {
      <bm-skeleton class="mt-6 block" [lines]="6" />
    } @else if (view.data(); as detail) {
      @let a = detail.account;
      <header
        class="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6"
      >
        <div>
          <h1 class="text-3xl leading-tight font-semibold text-text">
            {{ a.fullName || a.email }}
          </h1>
          <p class="mt-1 text-muted">{{ a.email }}</p>
        </div>
        <bm-badge [tone]="a.isActive ? 'success' : 'danger'">{{
          a.isActive ? 'Active' : 'Suspended'
        }}</bm-badge>
      </header>

      @if (failure(); as f) {
        <bm-form-alert
          class="mt-6"
          [heading]="isStale() ? 'This changed since you opened it' : 'The change was not saved'"
          [message]="isStale() ? 'Reload to see the latest state, then try again.' : f.message"
          [reference]="f.correlationId"
        />
        @if (isStale()) {
          <button bmButton class="mt-3" variant="secondary" type="button" (click)="reload()">
            Reload
          </button>
        }
      }

      <dl class="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-4">
        <div>
          <dt class="text-sm text-muted">Projects</dt>
          <dd class="text-2xl text-text">{{ a.projectCount }}</dd>
        </div>
        <div>
          <dt class="text-sm text-muted">Surveys</dt>
          <dd class="text-2xl text-text">{{ detail.surveyCount }}</dd>
        </div>
        <div>
          <dt class="text-sm text-muted">Reports</dt>
          <dd class="text-2xl text-text">{{ detail.reportCount }}</dd>
        </div>
        <div>
          <dt class="text-sm text-muted">Architect requests</dt>
          <dd class="text-2xl text-text">{{ detail.architectRequestCount }}</dd>
        </div>
      </dl>
      <p class="mt-4 text-sm text-muted">
        Created {{ a.createdAtUtc.slice(0, 10) }}. Roles:
        <span class="text-text">{{ a.roles.length ? a.roles.join(', ') : 'Customer' }}</span>.
        @if (detail.staffModules.length) {
          Staff modules: <span class="text-text">{{ detail.staffModules.join(', ') }}</span>.
        }
      </p>

      <section class="mt-10" aria-labelledby="status-heading">
        <h2 id="status-heading" class="text-lg font-semibold text-text">Account status</h2>
        <p class="mt-1 text-sm text-muted">
          Suspending an account ends all of its sessions. The reason is kept in the audit log.
        </p>
        <button
          bmButton
          class="mt-4"
          type="button"
          [variant]="a.isActive ? 'danger' : 'primary'"
          [loading]="busy()"
          (click)="toggleActive(a.userId, a.isActive, a.email)"
        >
          {{ a.isActive ? 'Suspend account' : 'Activate account' }}
        </button>
      </section>

      <section class="mt-10" aria-labelledby="roles-heading">
        <h2 id="roles-heading" class="text-lg font-semibold text-text">Roles</h2>
        <p class="mt-1 text-sm text-muted">
          Staff accounts are created from the Staff page. Only admins can grant these roles.
        </p>
        <ul class="mt-4 flex flex-col gap-4">
          @for (g of grantable; track g.role) {
            @let has = a.roles.includes(g.role);
            <li class="flex flex-wrap items-center justify-between gap-3 surface-card p-4">
              <div>
                <p class="text-text">{{ g.label }}</p>
                <p class="text-sm text-muted">{{ g.hint }}</p>
              </div>
              <button
                bmButton
                variant="secondary"
                type="button"
                [disabled]="busy()"
                (click)="toggleRole(a.userId, g.role, g.label, has, a.email)"
              >
                {{ has ? 'Revoke ' + g.label : 'Grant ' + g.label }}
              </button>
            </li>
          }
        </ul>
      </section>

      <section class="mt-10" aria-labelledby="entitlement-heading">
        <bm-entitlement-grant [userId]="a.userId" />
      </section>
    }
  `,
})
export class AdminAccountDetailPage implements OnInit {
  /** Route parameter `:userId` (component input binding). */
  readonly userId = input.required<string>();
  private readonly admin = inject(AdminApi);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly grantable = GRANTABLE;
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() => this.admin.account(this.userId()));

  ngOnInit(): void {
    this.view.load();
  }

  protected isStale(): boolean {
    return this.failure()?.kind === 'conflict';
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async toggleActive(userId: string, isActive: boolean, email: string): Promise<void> {
    const reason = await this.confirm.confirmWithReason({
      title: isActive ? 'Suspend this account?' : 'Activate this account?',
      message: isActive
        ? `${email} will be signed out everywhere and cannot sign in until it is activated again.`
        : `${email} will be able to sign in again.`,
      confirmLabel: isActive ? 'Suspend account' : 'Activate account',
      tone: isActive ? 'danger' : 'default',
      reason: { label: 'Reason (kept in the audit log)' },
    });
    if (reason === null) return;
    this.run(
      this.admin.setAccountActive(userId, !isActive, reason),
      isActive ? 'Account suspended' : 'Account activated',
    );
  }

  protected async toggleRole(
    userId: string,
    role: GrantableRole,
    label: string,
    has: boolean,
    email: string,
  ): Promise<void> {
    const ok = await this.confirm.confirm({
      title: has ? `Revoke ${label} from this account?` : `Grant ${label} to this account?`,
      message: has
        ? `${email} will lose the ${label} role immediately.`
        : `${email} will gain the ${label} role immediately.`,
      confirmLabel: has ? `Revoke ${label}` : `Grant ${label}`,
      tone: role === 'ADMIN' || has ? 'danger' : 'default',
    });
    if (!ok) return;
    this.run(this.admin.setRole(userId, role, !has), has ? `${label} revoked` : `${label} granted`);
  }

  private run(action: Observable<unknown>, success: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    action.pipe(take(1)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(success);
        this.view.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.failure.set(toAppError(e));
      },
    });
  }
}
