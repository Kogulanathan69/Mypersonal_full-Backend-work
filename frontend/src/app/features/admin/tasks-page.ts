import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../core/feedback/toast.service';
import { createSubmitState } from '../../shared/forms/submit-state';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { BmCell, DataTable, TableColumn } from '../../shared/ui/data-table/data-table';
import { FormField } from '../../shared/ui/form-field/form-field';
import { BmInput } from '../../shared/ui/form-field/input.directive';
import { Paginator } from '../../shared/ui/paginator/paginator';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminApi } from './admin-api';
import { AdminFailure } from './admin-failure';
import { createLoader } from './loader';
import { TASK_LABELS, TASK_STATUSES, taskLabel, taskTone } from './task-status';

const PAGE_SIZE = 25;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Operational tasks: list with a status filter, and create a task for a staff member. */
@Component({
  selector: 'bm-admin-tasks',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    AdminFailure,
    Badge,
    BmCell,
    BmInput,
    Button,
    DataTable,
    EmptyState,
    ErrorState,
    FormField,
    Paginator,
    Skeleton,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Tasks</h1>
      <p class="mt-2 text-muted">
        Operational work assigned to staff. Open a task to move it forward.
      </p>
    </header>

    <section class="mt-6 surface-card p-5" aria-labelledby="create-task-heading">
      <h2 id="create-task-heading" class="text-lg font-semibold text-text">Create a task</h2>
      @if (createdTitle(); as t) {
        <p class="mt-3 text-sm text-success" role="status">Task "{{ t }}" created.</p>
      }
      <bm-admin-failure
        class="mt-4 block"
        heading="The task was not created"
        [error]="submit$.error()"
        (reload)="submit$.reset()"
      />
      <form
        [formGroup]="form"
        (ngSubmit)="create()"
        novalidate
        class="mt-4 grid gap-5 md:grid-cols-2"
      >
        <bm-form-field label="Assignee" [control]="form.controls.assigneeId" [required]="true">
          <select bmInput formControlName="assigneeId" (change)="form.controls.module.reset('')">
            <option value="">Choose a staff member</option>
            @for (s of staff(); track s.userId) {
              <option [value]="s.userId">{{ s.fullName || s.email }}</option>
            }
          </select>
        </bm-form-field>
        <bm-form-field
          label="Module"
          [control]="form.controls.module"
          [required]="true"
          hint="Only modules the assignee can view."
        >
          <select bmInput formControlName="module">
            <option value="">Choose a module</option>
            @for (m of assigneeModules(); track m) {
              <option [value]="m">{{ m }}</option>
            }
          </select>
        </bm-form-field>
        <bm-form-field label="Title" [control]="form.controls.title" [required]="true">
          <input bmInput type="text" formControlName="title" autocomplete="off" />
        </bm-form-field>
        <bm-form-field label="Project id" [control]="form.controls.projectId">
          <input bmInput type="text" formControlName="projectId" autocomplete="off" />
        </bm-form-field>
        <div class="md:col-span-2">
          <bm-form-field label="Description" [control]="form.controls.description">
            <textarea bmInput rows="3" formControlName="description"></textarea>
          </bm-form-field>
        </div>
        <div class="md:col-span-2">
          <button bmButton type="submit" [loading]="submit$.pending()">Create task</button>
        </div>
      </form>
    </section>

    <div class="mt-8">
      <label for="task-status" class="mb-1.5 block text-sm font-medium text-text">Status</label>
      <select
        id="task-status"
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
          <bm-empty-state title="No tasks" message="Create one above." icon="check-circle" />
        } @else {
          <bm-data-table caption="Tasks" rowKey="taskId" [columns]="columns" [rows]="result.items">
            <ng-template bmCell="title" let-row>
              <a [routerLink]="['/admin/tasks', row.taskId]">{{ row.title }}</a>
            </ng-template>
            <ng-template bmCell="status" let-row>
              <bm-badge [tone]="tone(row.status)">{{ label(row.status) }}</bm-badge>
            </ng-template>
            <ng-template bmCell="assignee" let-row>{{ assigneeName(row.assignedTo) }}</ng-template>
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
export class AdminTasksPage implements OnInit {
  private readonly admin = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly statuses = TASK_STATUSES;
  protected readonly labels = TASK_LABELS;
  protected readonly label = taskLabel;
  protected readonly tone = taskTone;
  protected readonly status = signal('');
  private readonly pageNumber = signal(1);
  protected readonly columns: readonly TableColumn[] = [
    { key: 'title', header: 'Task' },
    { key: 'module', header: 'Module', hideOnMobile: true },
    { key: 'status', header: 'Status' },
    { key: 'assignee', header: 'Assignee', hideOnMobile: true },
    { key: 'updatedAtUtc', header: 'Updated', hideOnMobile: true },
  ];

  protected readonly view = createLoader(() =>
    this.admin.tasks({ page: this.pageNumber(), pageSize: PAGE_SIZE, status: this.status() }),
  );
  private readonly staffLoader = createLoader(() => this.admin.staff({ page: 1, pageSize: 100 }));
  protected readonly staff = computed(() => this.staffLoader.data()?.items ?? []);

  protected readonly form = this.fb.group({
    assigneeId: ['', [Validators.required]],
    module: ['', [Validators.required]],
    title: ['', [Validators.required, Validators.maxLength(200)]],
    projectId: ['', [Validators.pattern(UUID)]],
    description: ['', [Validators.maxLength(2000)]],
  });
  private readonly assignee = signal('');
  protected readonly assigneeModules = computed(
    () => this.staff().find((s) => s.userId === this.assignee())?.modules ?? [],
  );
  protected readonly submit$ = createSubmitState();
  protected readonly createdTitle = signal<string | null>(null);

  constructor() {
    this.form.controls.assigneeId.valueChanges.subscribe((v) => this.assignee.set(v));
  }

  ngOnInit(): void {
    this.view.load();
    this.staffLoader.load();
  }

  protected assigneeName(userId: string): string {
    const s = this.staff().find((x) => x.userId === userId);
    return s ? s.fullName || s.email : userId.slice(0, 8);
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

  protected create(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    this.createdTitle.set(null);
    this.submit$.run(
      () =>
        this.admin.createTask({
          assigneeId: v.assigneeId,
          module: v.module,
          title: v.title.trim(),
          ...(v.description.trim() ? { description: v.description.trim() } : {}),
          ...(v.projectId.trim() ? { projectId: v.projectId.trim() } : {}),
        }),
      (task) => {
        this.createdTitle.set(task.title);
        this.toast.success('Task created');
        this.form.reset({ assigneeId: '', module: '', title: '', projectId: '', description: '' });
        this.pageNumber.set(1);
        this.view.load();
      },
    );
  }
}
