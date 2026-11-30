import { Dialog } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { createSubmitState } from '../../shared/forms/submit-state';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { BmCell, DataTable, TableColumn } from '../../shared/ui/data-table/data-table';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { FormAlert } from '../../shared/ui/form-alert/form-alert';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi, AdminStaff } from './admin-api';
import { createLoader } from './loader';
import {
  StaffModulesDialog,
  StaffModulesDialogData,
  TemporaryPasswordDialog,
  TemporaryPasswordDialogData,
} from './staff-dialogs';

const PAGE_SIZE = 25;

/** Staff accounts: create (email invitation), change modules, resend invitation, temporary password. */
@Component({
  selector: 'bm-admin-staff',
  imports: [
    ReactiveFormsModule,
    Badge,
    BmCell,
    BmInput,
    Button,
    DataTable,
    EmptyState,
    ErrorState,
    FormAlert,
    FormField,
    Paginator,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Staff</h1>
      <p class="mt-2 text-muted">
        Only an admin creates staff. A new staff member receives an email invitation to set a
        password.
      </p>
    </header>

    <section class="mt-6 surface-card p-5" aria-labelledby="create-staff-heading">
      <h2 id="create-staff-heading" class="text-lg font-semibold text-text">Add a staff member</h2>
      @if (created(); as c) {
        <bm-form-alert class="mt-4" tone="success" heading="Invitation sent" [message]="c" />
      }
      @if (createAlert(); as a) {
        <bm-form-alert
          class="mt-4"
          heading="Staff member not created"
          [message]="a.message"
          [reference]="a.correlationId"
        />
      }
      <form
        [formGroup]="form"
        (ngSubmit)="create()"
        novalidate
        class="mt-4 grid gap-5 md:grid-cols-2"
      >
        <bm-form-field label="Email" [control]="form.controls.email" [required]="true">
          <input
            bmInput
            type="email"
            formControlName="email"
            autocomplete="off"
            inputmode="email"
          />
        </bm-form-field>
        <bm-form-field label="Full name" [control]="form.controls.fullName" hint="Optional.">
          <input bmInput type="text" formControlName="fullName" autocomplete="off" />
        </bm-form-field>
        <fieldset class="md:col-span-2">
          <legend class="mb-1.5 text-sm font-medium text-text">Modules they may view</legend>
          @if (moduleNames().length === 0) {
            <p class="text-sm text-muted">Modules are not available yet.</p>
          } @else {
            <ul class="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
              @for (m of moduleNames(); track m) {
                <li>
                  <label class="flex min-h-11 items-center gap-3 text-sm text-text">
                    <input
                      type="checkbox"
                      class="size-4 accent-accent"
                      [checked]="picked().includes(m)"
                      (change)="togglePicked(m)"
                    />
                    {{ m }}
                  </label>
                </li>
              }
            </ul>
          }
        </fieldset>
        <div class="md:col-span-2">
          <button bmButton type="submit" [loading]="submit$.pending()">Send invitation</button>
        </div>
      </form>
    </section>

    @if (actionFailure(); as f) {
      <bm-form-alert
        class="mt-6"
        [heading]="stale() ? 'This changed since you opened it' : 'The change was not saved'"
        [message]="stale() ? 'Reload to see the latest staff list, then try again.' : f.message"
        [reference]="f.correlationId"
      />
      @if (stale()) {
        <button bmButton class="mt-3" variant="secondary" type="button" (click)="reload()">
          Reload
        </button>
      }
    }

    <div class="mt-8">
      @if (view.error(); as failure) {
        <bm-error-state [error]="failure" (retry)="reload()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as result) {
        @if (result.items.length === 0) {
          <bm-empty-state
            title="No staff yet"
            message="Add a staff member above. They receive an email invitation."
            icon="users"
          />
        } @else {
          <bm-data-table caption="Staff" rowKey="userId" [columns]="columns" [rows]="result.items">
            <ng-template bmCell="email" let-row>
              <p class="text-text">{{ row.fullName || row.email }}</p>
              @if (row.fullName) {
                <p class="text-xs text-muted">{{ row.email }}</p>
              }
            </ng-template>
            <ng-template bmCell="isActive" let-row>
              <bm-badge [tone]="row.isActive ? 'success' : 'danger'">{{
                row.isActive ? 'Active' : 'Suspended'
              }}</bm-badge>
            </ng-template>
            <ng-template bmCell="modules" let-row>{{
              row.modules.length ? row.modules.join(', ') : 'None'
            }}</ng-template>
            <ng-template bmCell="actions" let-row>
              <div class="flex flex-wrap justify-end gap-2">
                <button
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="'Edit modules for ' + row.email"
                  (click)="editModules(row)"
                >
                  Modules
                </button>
                <button
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="busy() || !row.isActive"
                  [attr.aria-label]="'Resend invitation to ' + row.email"
                  (click)="resend(row)"
                >
                  Resend invitation
                </button>
                <button
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="busy() || !row.isActive"
                  [attr.aria-label]="'Issue a temporary password for ' + row.email"
                  (click)="temporaryPassword(row)"
                >
                  Temporary password
                </button>
              </div>
            </ng-template>
          </bm-data-table>
          <bm-paginator
            class="mt-4 block"
            label="Staff pages"
            [page]="result.page"
            [pageSize]="result.pageSize"
            [total]="result.total"
            (pageChange)="setPage($event)"
          />
        }
      }
    </div>
  `,
})
export class AdminStaffPage implements OnInit {
  private readonly admin = inject(AdminApi);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly columns: readonly TableColumn[] = [
    { key: 'email', header: 'Staff member' },
    { key: 'isActive', header: 'Status' },
    { key: 'modules', header: 'Modules', hideOnMobile: true },
    { key: 'actions', header: '', align: 'end' },
  ];

  private readonly pageNumber = signal(1);
  protected readonly view = createLoader(() =>
    this.admin.staff({ page: this.pageNumber(), pageSize: PAGE_SIZE }),
  );
  private readonly modules = createLoader(() => this.admin.modules());
  protected readonly moduleNames = computed(() => this.modules.data()?.modules ?? []);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    fullName: ['', [Validators.maxLength(200)]],
  });
  protected readonly picked = signal<readonly string[]>([]);
  protected readonly submit$ = createSubmitState();
  protected readonly created = signal<string | null>(null);
  protected readonly createAlert = computed<AppError | null>(() => this.submit$.error());

  protected readonly busy = signal(false);
  protected readonly actionFailure = signal<AppError | null>(null);
  protected readonly stale = computed(() => this.actionFailure()?.kind === 'conflict');

  ngOnInit(): void {
    this.view.load();
    this.modules.load();
  }

  protected reload(): void {
    this.actionFailure.set(null);
    this.view.load();
  }

  protected setPage(page: number): void {
    this.pageNumber.set(page);
    this.view.load();
  }

  protected togglePicked(module: string): void {
    this.picked.update((list) =>
      list.includes(module) ? list.filter((m) => m !== module) : [...list, module],
    );
  }

  protected create(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { email, fullName } = this.form.getRawValue();
    this.created.set(null);
    this.submit$.run(
      () =>
        this.admin.createStaff({
          email: email.trim(),
          ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
          modules: this.picked(),
        }),
      (result) => {
        this.created.set(
          result.invitationSent
            ? `An invitation was emailed to ${email.trim()}.`
            : `${email.trim()} was added, but the invitation email could not be sent. Use "Resend invitation".`,
        );
        this.form.reset({ email: '', fullName: '' });
        this.picked.set([]);
        this.pageNumber.set(1);
        this.view.load();
      },
    );
  }

  protected async editModules(row: AdminStaff): Promise<void> {
    const data: StaffModulesDialogData = {
      email: row.email,
      allModules: this.moduleNames(),
      selected: row.modules,
    };
    const ref = this.dialog.open<readonly string[], StaffModulesDialogData>(StaffModulesDialog, {
      data,
      ariaLabelledBy: 'staff-modules-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const chosen = await firstValueFrom(ref.closed);
    if (!chosen) return;
    this.run(
      this.admin.setStaffModules(row.userId, chosen, row.scopeVersion),
      `Modules updated for ${row.email}`,
    );
  }

  protected async resend(row: AdminStaff): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Resend the invitation?',
      message: `${row.email} will receive a new email invitation to set a password.`,
      confirmLabel: 'Resend invitation',
    });
    if (!ok) return;
    this.run(this.admin.resendInvitation(row.userId), `Invitation resent to ${row.email}`);
  }

  protected async temporaryPassword(row: AdminStaff): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Issue a temporary password?',
      message: `A new temporary password replaces the current one for ${row.email}. You will see it once and must pass it on securely; they must change it at first sign-in.`,
      confirmLabel: 'Issue temporary password',
      tone: 'danger',
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.actionFailure.set(null);
    this.admin
      .issueTemporaryPassword(row.userId)
      .pipe(take(1))
      .subscribe({
        next: (result) => {
          this.busy.set(false);
          const data: TemporaryPasswordDialogData = {
            email: row.email,
            temporaryPassword: result.temporaryPassword,
          };
          this.dialog.open(TemporaryPasswordDialog, {
            data,
            ariaLabelledBy: 'temporary-password-title',
            restoreFocus: true,
            backdropClass: 'bm-dialog-backdrop',
            disableClose: false,
          });
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.actionFailure.set(toAppError(e));
        },
      });
  }

  private run(action: Observable<unknown>, success: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.actionFailure.set(null);
    action.pipe(take(1)).subscribe({
      next: () => {
        this.busy.set(false);
        this.toast.success(success);
        this.view.load();
      },
      error: (e: unknown) => {
        this.busy.set(false);
        this.actionFailure.set(toAppError(e));
      },
    });
  }
}
