import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { AccessService } from '../../core/auth/access.service';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Badge, BadgeTone } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { BmCell, DataTable, TableColumn } from '../../shared/ui/data-table/data-table';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminFailure } from '../admin/admin-failure';
import { createLoader } from '../admin/loader';
import { ProposalDialogData, ProposalSubmitDialog } from './proposal-submit-dialog';
import { ProposalInput, StaffApi, StaffProposal } from './staff-api';

const PAGE_SIZE = 25;
const TONE: Record<string, BadgeTone> = {
  PENDING: 'info',
  APPLIED: 'success',
  REJECTED: 'danger',
  STALE: 'warning',
  WITHDRAWN: 'neutral',
};

/** The staff member's own proposals. Staff never save changes directly: an admin approves each one. */
@Component({
  selector: 'bm-staff-proposals',
  imports: [
    FormsModule,
    AdminFailure,
    Badge,
    BmCell,
    Button,
    DataTable,
    EmptyState,
    ErrorState,
    Paginator,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div>
        <h1 class="text-3xl leading-tight font-semibold text-text">Proposals</h1>
        <p class="mt-2 max-w-2xl text-muted">
          Changes you suggest.
          <strong class="text-text">Nothing changes until an admin approves it.</strong>
          You can withdraw a proposal while it is pending.
        </p>
      </div>
      <button bmButton type="button" [disabled]="busy()" (click)="propose()">New proposal</button>
    </header>

    @if (submitted()) {
      <p class="mt-6 text-success" role="status">
        Proposal submitted for admin approval. It appears below as Pending.
      </p>
    }
    <bm-admin-failure
      class="mt-6 block"
      heading="The proposal was not submitted"
      [error]="failure()"
      (reload)="reload()"
    />

    <div class="mt-6">
      <label for="staff-proposal-status" class="mb-1.5 block text-sm font-medium text-text"
        >Status</label
      >
      <select
        id="staff-proposal-status"
        class="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3.5 text-text focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-focus"
        [ngModel]="status()"
        (ngModelChange)="setStatus($event)"
      >
        <option value="">All</option>
        <option value="PENDING">Pending</option>
        <option value="APPLIED">Applied</option>
        <option value="REJECTED">Rejected</option>
        <option value="STALE">Stale</option>
        <option value="WITHDRAWN">Withdrawn</option>
      </select>
    </div>

    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as result) {
        @if (result.items.length === 0) {
          <bm-empty-state
            title="No proposals"
            message="Propose a change and an admin will review it."
            icon="file-text"
          />
        } @else {
          <bm-data-table
            caption="Your proposals"
            rowKey="proposalId"
            [columns]="columns"
            [rows]="result.items"
          >
            <ng-template bmCell="target" let-row>
              <p class="text-text">{{ row.targetKey }}</p>
              <p class="text-xs text-muted">{{ row.targetType }} · {{ row.changeType }}</p>
            </ng-template>
            <ng-template bmCell="status" let-row>
              <bm-badge [tone]="tone(row.status)">{{ row.status }}</bm-badge>
              @if (row.reviewNote) {
                <p class="mt-1 text-xs text-muted">{{ row.reviewNote }}</p>
              }
            </ng-template>
            <ng-template bmCell="proposedAtUtc" let-row>{{
              row.proposedAtUtc.slice(0, 10)
            }}</ng-template>
            <ng-template bmCell="actions" let-row>
              @if (row.status === 'PENDING') {
                <button
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="'Withdraw proposal for ' + row.targetKey"
                  (click)="withdraw(row)"
                >
                  Withdraw
                </button>
              }
            </ng-template>
          </bm-data-table>
          <bm-paginator
            class="mt-4 block"
            label="Proposal pages"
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
export class StaffProposalsPage implements OnInit {
  private readonly api = inject(StaffApi);
  private readonly access = inject(AccessService);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly columns: readonly TableColumn[] = [
    { key: 'target', header: 'Proposal' },
    { key: 'status', header: 'Status' },
    { key: 'proposedAtUtc', header: 'Proposed', hideOnMobile: true },
    { key: 'actions', header: '', align: 'end' },
  ];
  protected readonly status = signal('');
  private readonly pageNumber = signal(1);
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() =>
    this.api.proposals({ page: this.pageNumber(), pageSize: PAGE_SIZE, status: this.status() }),
  );

  ngOnInit(): void {
    this.view.load();
  }

  protected tone(status: string): BadgeTone {
    return TONE[status] ?? 'neutral';
  }

  protected setStatus(value: string): void {
    this.status.set(value);
    this.pageNumber.set(1);
    this.view.load();
  }

  protected setPage(page: number): void {
    this.pageNumber.set(page);
    this.view.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async propose(): Promise<void> {
    const ref = this.dialog.open<ProposalInput, ProposalDialogData>(ProposalSubmitDialog, {
      data: { modules: this.access.modules() },
      ariaLabelledBy: 'proposal-submit-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const input = await firstValueFrom(ref.closed);
    if (!input || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.submitted.set(false);
    this.api
      .submitProposal(input)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.submitted.set(true);
          this.toast.success('Proposal submitted for admin approval');
          this.status.set('');
          this.pageNumber.set(1);
          this.view.load();
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
  }

  protected async withdraw(row: StaffProposal): Promise<void> {
    const ok = await this.confirm.confirm({
      title: 'Withdraw this proposal?',
      message: `The proposal for ${row.targetKey} will no longer be reviewed. You can submit a new one later.`,
      confirmLabel: 'Withdraw proposal',
      tone: 'danger',
    });
    if (!ok || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.submitted.set(false);
    this.api
      .withdrawProposal(row.proposalId, row.rowVersion)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success('Proposal withdrawn');
          this.view.load();
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
  }
}
