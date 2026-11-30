import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ErrorState } from '../../shared/ui/states/error-state';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { AdminApi } from './admin-api';
import { createLoader } from './loader';

/** Admin dashboard: counts by role and status, pending proposals and open tasks. */
@Component({
  selector: 'bm-admin-dashboard',
  imports: [ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Dashboard</h1>
      <p class="mt-2 text-muted">Accounts, projects and operational work at a glance.</p>
    </header>

    @if (view.error(); as failure) {
      <bm-error-state class="mt-8" [error]="failure" (retry)="view.load()" />
    } @else if (view.loading() && !view.data()) {
      <bm-skeleton class="mt-8 block" [lines]="6" />
    } @else if (view.data(); as v) {
      <dl class="mt-8 grid grid-cols-2 gap-6 lg:grid-cols-4">
        @for (stat of stats(v.d); track stat.label) {
          <div class="surface-card p-5">
            <dt class="text-sm text-muted">{{ stat.label }}</dt>
            <dd class="mt-1 text-4xl font-semibold text-accent">{{ stat.value }}</dd>
          </div>
        }
      </dl>

      <div class="mt-10 grid gap-8 lg:grid-cols-2">
        @for (group of groups(v.d); track group.title) {
          <section [attr.aria-labelledby]="group.id">
            <h2 [id]="group.id" class="text-lg font-semibold text-text">{{ group.title }}</h2>
            @if (group.rows.length === 0) {
              <p class="mt-2 text-sm text-muted">Nothing recorded yet.</p>
            } @else {
              <ul class="mt-3 divide-y divide-border">
                @for (row of group.rows; track row.status) {
                  <li class="flex justify-between py-2 text-sm">
                    <span class="text-muted">{{ row.status }}</span>
                    <span class="text-text">{{ row.count }}</span>
                  </li>
                }
              </ul>
            }
          </section>
        }
      </div>

      <section class="mt-10" aria-labelledby="modules-heading">
        <h2 id="modules-heading" class="text-lg font-semibold text-text">Admin modules</h2>
        <p class="mt-2 text-sm text-muted">
          Staff can be given view access to these modules. Every staff change is a proposal that an
          admin approves.
        </p>
        <ul class="mt-3 flex flex-wrap gap-2">
          @for (m of v.m.modules; track m) {
            <li class="rounded-pill bg-surface-raised px-3 py-1 text-xs text-text">{{ m }}</li>
          }
        </ul>
      </section>
    }
  `,
})
export class AdminDashboardPage implements OnInit {
  private readonly admin = inject(AdminApi);
  protected readonly view = createLoader(() =>
    forkJoin({ d: this.admin.dashboard(), m: this.admin.modules() }),
  );

  ngOnInit(): void {
    this.view.load();
  }

  protected stats(d: {
    customers: number;
    staff: number;
    admins: number;
    projects: number;
    pendingProposals: number;
    openTasks: number;
  }): readonly { label: string; value: number }[] {
    return [
      { label: 'Customers', value: d.customers },
      { label: 'Staff', value: d.staff },
      { label: 'Admins', value: d.admins },
      { label: 'Projects', value: d.projects },
      { label: 'Pending proposals', value: d.pendingProposals },
      { label: 'Open tasks', value: d.openTasks },
    ];
  }

  protected groups(d: {
    surveysByStatus: Record<string, number>;
    generationJobsByStatus: Record<string, number>;
    reportsByStatus: Record<string, number>;
    architectRequestsByStatus: Record<string, number>;
  }) {
    const rows = (counts: Record<string, number>) =>
      Object.entries(counts)
        .map(([status, count]) => ({ status, count }))
        .sort((a, b) => a.status.localeCompare(b.status));
    return [
      { id: 'surveys-heading', title: 'Survey uploads', rows: rows(d.surveysByStatus) },
      {
        id: 'jobs-heading',
        title: 'Generation jobs',
        rows: rows(d.generationJobsByStatus),
      },
      { id: 'reports-heading', title: 'Reports', rows: rows(d.reportsByStatus) },
      {
        id: 'requests-heading',
        title: 'Architect requests',
        rows: rows(d.architectRequestsByStatus),
      },
    ];
  }
}
