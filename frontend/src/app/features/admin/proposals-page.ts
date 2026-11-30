import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Badge, BadgeTone } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { BmCell, DataTable, TableColumn } from '../../shared/ui/data-table/data-table';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminFailure } from './admin-failure';
import { AdminApi, AdminProposal } from './admin-api';
import { createLoader } from './loader';
import { ProposalReviewDialog, ProposalReviewResult } from './proposal-review-dialog';

const PAGE_SIZE = 25;
const STATUS_TONE: Record<string, BadgeTone> = {
  PENDING: 'info',
  APPLIED: 'success',
  REJECTED: 'danger',
  STALE: 'warning',
  WITHDRAWN: 'neutral',
};

/** Staff change proposals. Staff never save directly: an admin approves or rejects each one. */
@Component({
  selector: 'bm-admin-proposals',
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
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Proposals</h1>
      <p class="mt-2 text-muted">
        Every staff change is a proposal. Nothing is applied until an admin approves it.
      </p>
    </header>

    <div class="mt-6">
      <label for="proposal-status" class="mb-1.5 block text-sm font-medium text-text">Status</label>
      <select
        id="proposal-status"
        class="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3.5 text-text focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-focus"
        [ngModel]="status()"
        (ngModelChange)="setStatus($event)"
      >
        <option value="PENDING">Pending</option>
        <option value="APPLIED">Applied</option>
        <option value="REJECTED">Rejected</option>
        <option value="STALE">Stale</option>
        <option value="WITHDRAWN">Withdrawn</option>
        <option value="">All</option>
      </select>
    </div>

    <bm-admin-failure class="mt-6 block" [error]="failure()" (reload)="reload()" />

    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as result) {
        @if (result.items.length === 0) {
          <bm-empty-state
            title="No proposals"
            message="Nothing matches this status."
            icon="file-text"
          />
        } @else {
          <bm-data-table
            caption="Proposals"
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
                  [attr.aria-label]="'Review proposal for ' + row.targetKey"
                  (click)="review(row)"
                >
                  Review
                </button>
              } @else if (row.reviewNote) {
                <span class="text-xs text-muted">{{ row.reviewNote }}</span>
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
export class AdminProposalsPage implements OnInit {
  private readonly admin = inject(AdminApi);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);

  protected readonly status = signal('PENDING');
  private readonly pageNumber = signal(1);
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly columns: readonly TableColumn[] = [
    { key: 'module', header: 'Module', hideOnMobile: true },
    { key: 'target', header: 'Target' },
    { key: 'status', header: 'Status' },
    { key: 'proposedAtUtc', header: 'Proposed', hideOnMobile: true },
    { key: 'actions', header: '', align: 'end' },
  ];
  protected readonly view = createLoader(() =>
    this.admin.proposals({ page: this.pageNumber(), pageSize: PAGE_SIZE, status: this.status() }),
  );

  ngOnInit(): void {
    this.view.load();
  }

  protected tone(status: string): BadgeTone {
    return STATUS_TONE[status] ?? 'neutral';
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

  protected async review(row: AdminProposal): Promise<void> {
    const ref = this.dialog.open<ProposalReviewResult, { proposal: AdminProposal }>(
      ProposalReviewDialog,
      {
        data: { proposal: row },
        ariaLabelledBy: 'proposal-review-title',
        restoreFocus: true,
        backdropClass: 'bm-dialog-backdrop',
      },
    );
    const result = await firstValueFrom(ref.closed);
    if (!result || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.admin
      .reviewProposal(row.proposalId, result.approve, row.rowVersion, result.note)
      .pipe(take(1))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.toast.success(
            result.approve ? 'Proposal approved and applied' : 'Proposal rejected',
          );
          this.view.load();
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
          // A stale proposal is recorded as Stale by the server, so the list has changed.
          if (toAppError(e).code === 'STALE_PROPOSAL') this.view.load();
        },
      });
  }
}
