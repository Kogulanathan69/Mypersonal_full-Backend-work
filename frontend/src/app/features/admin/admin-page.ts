import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { forkJoin, map } from 'rxjs';
import { ErrorState } from '../../shared/ui/states/error-state';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { AdminApi, AdminTask, AuditEvent, Integrity, MonitorRow } from './admin-api';
import { MONITORING_KINDS } from './admin.contracts';
import { createLoader } from './loader';

type Section = 'tasks' | 'audit' | 'monitoring';

interface OpsData {
  readonly tasks: AdminTask[];
  readonly audit: AuditEvent[];
  readonly integrity: Integrity | null;
  readonly monitoring: MonitorRow[];
}

const EMPTY: OpsData = { tasks: [], audit: [], integrity: null, monitoring: [] };

/**
 * Read-only operational lists: tasks, the audit chain and metadata monitoring. The tasks, audit
 * and monitoring screens are rebuilt with their write actions in the next slice.
 */
@Component({
  selector: 'bm-admin-page',
  imports: [EmptyState, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">{{ title() }}</h1>
    </header>

    @if (view.error(); as failure) {
      <bm-error-state class="mt-8" [error]="failure" (retry)="view.load()" />
    } @else if (view.loading() && !view.data()) {
      <bm-skeleton class="mt-8 block" [lines]="6" />
    } @else if (view.data(); as d) {
      @if (section() === 'tasks') {
        <div class="mt-8 divide-y divide-border border-y border-border">
          @for (t of d.tasks; track t.taskId) {
            <article class="py-5">
              <h2 class="text-lg text-text">{{ t.title }}</h2>
              <p class="text-sm text-muted">
                {{ t.module }} · {{ t.status }} · version {{ t.version }}
              </p>
            </article>
          } @empty {
            <bm-empty-state title="No operational tasks" icon="file-text" />
          }
        </div>
      }
      @if (section() === 'audit') {
        @if (d.integrity; as i) {
          <div class="mt-8 border-y border-border py-6">
            <strong
              class="text-2xl"
              [class.text-success]="i.intact"
              [class.text-danger]="!i.intact"
              >{{ i.intact ? 'Audit chain intact' : 'Audit chain damaged' }}</strong
            >
            <p class="mt-2 text-muted">{{ i.eventsChecked }} events checked</p>
          </div>
        }
        <div class="mt-6 divide-y divide-border">
          @for (e of d.audit; track e.sequence) {
            <article class="py-4">
              <p class="text-text">#{{ e.sequence }} · {{ e.action }}</p>
              <p class="text-sm text-muted">{{ e.targetType }} · {{ e.occurredAtUtc }}</p>
            </article>
          } @empty {
            <bm-empty-state title="No audit events" icon="shield" />
          }
        </div>
      }
      @if (section() === 'monitoring') {
        <p class="mt-4 text-sm text-muted">Metadata only. No customer documents are shown here.</p>
        <div class="mt-4 divide-y divide-border border-y border-border">
          @for (item of d.monitoring; track item.id) {
            <article class="py-4">
              <p class="text-text">{{ item.status }}</p>
              <p class="text-sm text-muted">Project {{ item.projectId }} · {{ item.atUtc }}</p>
            </article>
          } @empty {
            <bm-empty-state title="No matching operational records" icon="activity" />
          }
        </div>
      }
    }
  `,
})
export class AdminPage {
  readonly section = input<Section>('tasks');
  /** Route parameter `:kind` for the monitoring section. */
  readonly kind = input('projects');
  private readonly api = inject(AdminApi);

  protected readonly title = computed(() => {
    switch (this.section()) {
      case 'tasks':
        return 'Tasks';
      case 'audit':
        return 'Audit log';
      default:
        return MONITORING_KINDS.find((k) => k.kind === this.kind())?.label ?? 'Monitoring';
    }
  });

  protected readonly view = createLoader<OpsData>(() => {
    switch (this.section()) {
      case 'tasks':
        return this.api.tasks().pipe(map((p) => ({ ...EMPTY, tasks: p.items })));
      case 'audit':
        return forkJoin({ audit: this.api.audit(), integrity: this.api.verifyAudit() }).pipe(
          map((r) => ({ ...EMPTY, audit: r.audit.items, integrity: r.integrity })),
        );
      default:
        return this.api.monitor(this.kind()).pipe(map((p) => ({ ...EMPTY, monitoring: p.items })));
    }
  });

  constructor() {
    effect(() => {
      this.section();
      this.kind();
      untracked(() => this.view.load());
    });
  }
}
