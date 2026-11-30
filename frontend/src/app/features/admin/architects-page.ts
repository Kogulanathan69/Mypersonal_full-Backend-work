import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { createSubmitState } from '../../shared/forms/submit-state';
import { Badge, BadgeTone } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { BmCell, DataTable, TableColumn } from '../../shared/ui/data-table/data-table';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi, AdminArchitect } from './admin-api';
import { AdminFailure } from './admin-failure';
import {
  ArchitectListingDialog,
  ArchitectVerificationDialog,
  ListingResult,
  VerificationResult,
} from './architect-dialogs';
import { createLoader } from './loader';

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const TONE: Record<string, BadgeTone> = {
  VERIFIED: 'success',
  REJECTED: 'danger',
  UNVERIFIED: 'neutral',
};

/** Architect directory: create entries, record verification and control the public listing. */
@Component({
  selector: 'bm-admin-architects',
  imports: [
    ReactiveFormsModule,
    AdminFailure,
    Badge,
    BmCell,
    BmInput,
    Button,
    DataTable,
    EmptyState,
    ErrorState,
    FormField,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Architects</h1>
      <p class="mt-2 max-w-2xl text-muted">
        The directory customers can contact. Verification records what an admin checked.
        <strong class="text-text">BuildMind does not certify professional registration.</strong>
      </p>
    </header>

    <section class="mt-6 surface-card p-5" aria-labelledby="create-architect-heading">
      <h2 id="create-architect-heading" class="text-lg font-semibold text-text">
        Add a directory entry
      </h2>
      <p class="mt-1 text-sm text-muted">
        The account must already have the Architect role (Accounts, then the account).
      </p>
      @if (createdName(); as n) {
        <p class="mt-3 text-sm text-success" role="status">{{ n }} added to the directory.</p>
      }
      <bm-admin-failure
        class="mt-4 block"
        heading="The entry was not created"
        [error]="submit$.error()"
        (reload)="submit$.reset()"
      />
      <form
        [formGroup]="form"
        (ngSubmit)="create()"
        novalidate
        class="mt-4 grid gap-5 md:grid-cols-2"
      >
        <bm-form-field label="Account id" [control]="form.controls.userId" [required]="true">
          <input bmInput type="text" formControlName="userId" autocomplete="off" />
        </bm-form-field>
        <bm-form-field label="Display name" [control]="form.controls.displayName" [required]="true">
          <input bmInput type="text" formControlName="displayName" autocomplete="off" />
        </bm-form-field>
        <bm-form-field label="Registration number" [control]="form.controls.registrationNumber">
          <input bmInput type="text" formControlName="registrationNumber" autocomplete="off" />
        </bm-form-field>
        <div class="flex items-end">
          <button bmButton type="submit" [loading]="submit$.pending()">Add to directory</button>
        </div>
      </form>
    </section>

    <bm-admin-failure class="mt-6 block" [error]="failure()" (reload)="reload()" />

    <div class="mt-8">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as architects) {
        @if (architects.length === 0) {
          <bm-empty-state
            title="No architects yet"
            message="Add a directory entry above."
            icon="compass"
          />
        } @else {
          <bm-data-table
            caption="Architect directory"
            rowKey="recipientId"
            [columns]="columns"
            [rows]="architects"
          >
            <ng-template bmCell="displayName" let-row>
              <p class="text-text">{{ row.displayName }}</p>
              @if (row.registrationNumber) {
                <p class="text-xs text-muted">Reg. {{ row.registrationNumber }}</p>
              }
            </ng-template>
            <ng-template bmCell="verificationStatus" let-row>
              <bm-badge [tone]="tone(row.verificationStatus)">{{
                row.verificationStatus
              }}</bm-badge>
              @if (row.verificationReference) {
                <p class="mt-1 text-xs text-muted">{{ row.verificationReference }}</p>
              }
            </ng-template>
            <ng-template bmCell="isListed" let-row>
              {{ row.isListed ? 'Listed' : 'Not listed'
              }}{{ row.isListed && !row.acceptingRequests ? ', not accepting' : '' }}
            </ng-template>
            <ng-template bmCell="actions" let-row>
              <div class="flex flex-wrap justify-end gap-2">
                <button
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="'Set verification for ' + row.displayName"
                  (click)="verification(row)"
                >
                  Verification
                </button>
                <button
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="'Set listing for ' + row.displayName"
                  (click)="listing(row)"
                >
                  Listing
                </button>
              </div>
            </ng-template>
          </bm-data-table>
        }
      }
    </div>
  `,
})
export class AdminArchitectsPage implements OnInit {
  private readonly admin = inject(AdminApi);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly columns: readonly TableColumn[] = [
    { key: 'displayName', header: 'Architect' },
    { key: 'verificationStatus', header: 'Verification' },
    { key: 'isListed', header: 'Directory', hideOnMobile: true },
    { key: 'actions', header: '', align: 'end' },
  ];
  protected readonly view = createLoader(() => this.admin.architects());
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);

  protected readonly form = this.fb.group({
    userId: ['', [Validators.required, Validators.pattern(UUID)]],
    displayName: ['', [Validators.required, Validators.maxLength(100)]],
    registrationNumber: ['', [Validators.maxLength(64)]],
  });
  protected readonly submit$ = createSubmitState();
  protected readonly createdName = signal<string | null>(null);

  ngOnInit(): void {
    this.view.load();
  }

  protected tone(status: string): BadgeTone {
    return TONE[status] ?? 'neutral';
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected create(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.createdName.set(null);
    this.submit$.run(
      () =>
        this.admin.createArchitect({
          userId: v.userId.trim(),
          displayName: v.displayName.trim(),
          ...(v.registrationNumber.trim()
            ? { registrationNumber: v.registrationNumber.trim() }
            : {}),
        }),
      (created) => {
        this.createdName.set(created.displayName);
        this.form.reset({ userId: '', displayName: '', registrationNumber: '' });
        this.view.load();
      },
    );
  }

  protected async verification(row: AdminArchitect): Promise<void> {
    const ref = this.dialog.open<VerificationResult, { architect: AdminArchitect }>(
      ArchitectVerificationDialog,
      {
        data: { architect: row },
        ariaLabelledBy: 'architect-verification-title',
        restoreFocus: true,
        backdropClass: 'bm-dialog-backdrop',
      },
    );
    const result = await firstValueFrom(ref.closed);
    if (!result) return;
    this.run(
      this.admin.setArchitectVerification(
        row.recipientId,
        result.status,
        result.reference,
        row.rowVersion,
      ),
      `Verification saved for ${row.displayName}`,
    );
  }

  protected async listing(row: AdminArchitect): Promise<void> {
    const ref = this.dialog.open<ListingResult, { architect: AdminArchitect }>(
      ArchitectListingDialog,
      {
        data: { architect: row },
        ariaLabelledBy: 'architect-listing-title',
        restoreFocus: true,
        backdropClass: 'bm-dialog-backdrop',
      },
    );
    const result = await firstValueFrom(ref.closed);
    if (!result) return;
    this.run(
      this.admin.setArchitectListing(
        row.recipientId,
        result.isListed,
        result.acceptingRequests,
        row.rowVersion,
      ),
      `Listing saved for ${row.displayName}`,
    );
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
