import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Badge } from '../../shared/ui/badge/badge';
import { BmCell, DataTable, TableColumn } from '../../shared/ui/data-table/data-table';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { createLoader } from '../admin/loader';
import { TASK_LABELS, TASK_STATUSES, taskLabel, taskTone } from '../admin/task-status';
import { StaffApi } from './staff-api';

const PAGE_SIZE = 25;

/** Tasks assigned to the signed-in staff member. */
@Component({
  selector: 'bm-staff-tasks',
  imports: [
    FormsModule,
    RouterLink,
    Badge,
    BmCell,
    DataTable,
    EmptyState,
    ErrorState,
    Paginator,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Tasks</h1>
      <p class="mt-2 text-muted">
        Work assigned to you. Open a task to move it forward or add a note.
      </p>
    </header>

    <div class="mt-6">
      <label for="staff-task-status" class="mb-1.5 block text-sm font-medium text-text"
        >Status</label
      >
      <select
        id="staff-task-status"
        class="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3.5 text-text focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-focus"
        [ngModel]="status()"
        (ngModelChange)="setStatus($event)"
      >
        <option value="">All</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ labels[s] }}</option>
        }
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
            title="No tasks"
            message="Nothing is assigned to you with this status."
            icon="check-circle"
          />
        } @else {
          <bm-data-table
            caption="Your tasks"
            rowKey="taskId"
            [columns]="columns"
            [rows]="result.items"
          >
            <ng-template bmCell="title" let-row>
              <a [routerLink]="['/staff/tasks', row.taskId]">{{ row.title }}</a>
            </ng-template>
            <ng-template bmCell="status" let-row>
              <bm-badge [tone]="tone(row.status)">{{ label(row.status) }}</bm-badge>
            </ng-template>
            <ng-template bmCell="updatedAtUtc" let-row>{{
              row.updatedAtUtc.slice(0, 10)
            }}</ng-template>
          </bm-data-table>
          <bm-paginator
            class="mt-4 block"
            label="Task pages"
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
export class StaffTasksPage implements OnInit {
  private readonly api = inject(StaffApi);

  protected readonly statuses = TASK_STATUSES;
  protected readonly labels = TASK_LABELS;
  protected readonly label = taskLabel;
  protected readonly tone = taskTone;
  protected readonly columns: readonly TableColumn[] = [
    { key: 'title', header: 'Task' },
    { key: 'module', header: 'Module', hideOnMobile: true },
    { key: 'status', header: 'Status' },
    { key: 'updatedAtUtc', header: 'Updated', hideOnMobile: true },
  ];
  protected readonly status = signal('');
  private readonly pageNumber = signal(1);
  protected readonly view = createLoader(() =>
    this.api.tasks({ page: this.pageNumber(), pageSize: PAGE_SIZE, status: this.status() }),
  );

  ngOnInit(): void {
    this.view.load();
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
}
