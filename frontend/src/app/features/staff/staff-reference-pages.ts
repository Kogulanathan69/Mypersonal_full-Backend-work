import { Dialog } from '@angular/cdk/dialog';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { AccessService } from '../../core/auth/access.service';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { EmptyState } from '../../shared/ui/states/empty-state';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminFailure } from '../admin/admin-failure';
import { MONITORING_KINDS } from '../admin/admin.contracts';
import { createLoader } from '../admin/loader';
import { prettyJson } from '../admin/proposal-review-dialog';
import { RegulationBanner } from '../admin/regulation-banner';
import { REVIEW_STATUSES, reviewTone } from '../admin/regulation-status';
import { ProposalDialogData, ProposalSubmitDialog } from './proposal-submit-dialog';
import { ProposalInput, StaffApi } from './staff-api';

/** Metadata monitoring for one kind (the route and the sidebar only offer kinds the modules allow). */
@Component({
  selector: 'bm-staff-monitoring',
  imports: [EmptyState, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">{{ title() }}</h1>
      <p class="mt-2 text-muted">Metadata only. No customer documents are shown here.</p>
    </header>
    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as page) {
        @if (page.items.length === 0) {
          <bm-empty-state title="No matching records" icon="activity" />
        } @else {
          <ul class="divide-y divide-border border-y border-border">
            @for (item of page.items; track item.id) {
              <li class="py-4">
                <p class="text-text">{{ item.status }}</p>
                <p class="text-sm text-muted">Project {{ item.projectId }} · {{ item.atUtc }}</p>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class StaffMonitoringPage {
  /** Route parameter `:kind`. */
  readonly kind = input('projects');
  private readonly api = inject(StaffApi);

  protected readonly title = computed(
    () => MONITORING_KINDS.find((k) => k.kind === this.kind())?.label ?? 'Monitoring',
  );
  protected readonly view = createLoader(() => this.api.monitor(this.kind()));

  constructor() {
    effect(() => {
      this.kind();
      untracked(() => this.view.load());
    });
  }
}

/** System policies, read-only, with a way to propose a change. */
@Component({
  selector: 'bm-staff-policies',
  imports: [AdminFailure, Button, EmptyState, ErrorState, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
      <div>
        <h1 class="text-3xl leading-tight font-semibold text-text">Policies</h1>
        <p class="mt-2 max-w-2xl text-muted">
          Read-only. To change anything, propose it and an admin approves it.
        </p>
      </div>
      <button bmButton type="button" [disabled]="busy()" (click)="propose()">
        Propose a new policy
      </button>
    </header>

    @if (submitted()) {
      <p class="mt-6 text-success" role="status">Proposal submitted for admin approval.</p>
    }
    <bm-admin-failure
      class="mt-6 block"
      heading="The proposal was not submitted"
      [error]="failure()"
      (reload)="reload()"
    />

    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as policies) {
        @if (policies.length === 0) {
          <bm-empty-state title="No policies yet" icon="settings" />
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
                    [attr.aria-label]="'Propose a change to ' + p.key"
                    (click)="propose(p)"
                  >
                    Propose a change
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
export class StaffPoliciesPage implements OnInit {
  private readonly api = inject(StaffApi);
  private readonly access = inject(AccessService);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);

  protected readonly pretty = prettyJson;
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly view = createLoader(() => this.api.policies());

  ngOnInit(): void {
    this.view.load();
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async propose(policy?: {
    key: string;
    version: number;
    valueJson: string;
  }): Promise<void> {
    const ref = this.dialog.open<ProposalInput, ProposalDialogData>(ProposalSubmitDialog, {
      data: {
        modules: this.access.modules(),
        prefill: {
          targetType: 'SYSTEM_POLICY',
          ...(policy
            ? {
                changeType: 'UPDATE' as const,
                targetKey: policy.key,
                baseVersion: policy.version,
                payload: JSON.parse(policy.valueJson) as unknown,
              }
            : {}),
        },
      },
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
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
  }
}

/** Admin-approved regulatory constraint sets, read-only. */
@Component({
  selector: 'bm-staff-constraints',
  imports: [Badge, EmptyState, ErrorState, RegulationBanner, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Regulatory constraints</h1>
      <p class="mt-2 max-w-2xl text-muted">
        Read-only. To change anything, propose it and an admin approves it.
      </p>
    </header>
    <bm-regulation-banner class="mt-6 block" />
    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as sets) {
        @if (sets.length === 0) {
          <bm-empty-state
            title="No constraint sets"
            message="No regulatory constraint set has been approved yet."
            icon="shield"
          />
        } @else {
          <ul class="flex flex-col gap-4">
            @for (s of sets; track s.id) {
              <li class="surface-card p-5">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 class="text-lg font-semibold text-text">{{ s.constraintKey }}</h2>
                    <p class="text-xs text-muted">
                      {{ s.jurisdiction }} · rule set {{ s.ruleSetVersion }} · version
                      {{ s.version }} ·
                      {{ s.provenance }}
                    </p>
                  </div>
                  <bm-badge tone="info">{{ s.status }}</bm-badge>
                </div>
                <details class="mt-3">
                  <summary class="cursor-pointer text-sm">Show the document</summary>
                  <pre
                    class="mt-2 max-h-60 overflow-auto rounded-md bg-surface-raised p-3 text-xs text-text"
                    >{{ pretty(s.document) }}</pre>
                </details>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class StaffConstraintsPage implements OnInit {
  private readonly api = inject(StaffApi);
  protected readonly view = createLoader(() => this.api.constraintSets());

  ngOnInit(): void {
    this.view.load();
  }

  protected pretty(value: unknown): string {
    return JSON.stringify(value, null, 2);
  }
}

/** Extracted rule candidates, read-only, with the source page and the original text. */
@Component({
  selector: 'bm-staff-candidates',
  imports: [FormsModule, Badge, EmptyState, ErrorState, RegulationBanner, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="border-b border-border pb-6">
      <h1 class="text-3xl leading-tight font-semibold text-text">Rule candidates</h1>
      <p class="mt-2 max-w-2xl text-muted">
        Candidate rules extracted from source documents. They are unverified drafts and read-only
        here; an admin reviews them.
      </p>
    </header>
    <bm-regulation-banner class="mt-6 block" />
    <div class="mt-6">
      <label for="staff-candidate-status" class="mb-1.5 block text-sm font-medium text-text"
        >Review status</label
      >
      <select
        id="staff-candidate-status"
        class="min-h-11 rounded-md border border-border-strong bg-surface-raised px-3.5 text-text focus:border-accent focus:outline-none focus-visible:outline-2 focus-visible:outline-focus"
        [ngModel]="status()"
        (ngModelChange)="setStatus($event)"
      >
        <option value="">All</option>
        @for (s of statuses; track s) {
          <option [value]="s">{{ s }}</option>
        }
      </select>
    </div>
    <div class="mt-6">
      @if (view.error(); as loadError) {
        <bm-error-state [error]="loadError" (retry)="view.load()" />
      } @else if (view.loading() && !view.data()) {
        <bm-skeleton [lines]="6" />
      } @else if (view.data(); as items) {
        @if (items.length === 0) {
          <bm-empty-state
            title="No candidates"
            message="Nothing matches this status."
            icon="file-text"
          />
        } @else {
          <ul class="divide-y divide-border border-y border-border">
            @for (c of items; track c.id) {
              <li class="py-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <p class="text-text">{{ c.ruleKey }}</p>
                  <bm-badge [tone]="tone(c.reviewStatus)">{{ c.reviewStatus }}</bm-badge>
                </div>
                <p class="mt-1 text-sm text-text">{{ c.description }}</p>
                <p class="text-xs text-muted">
                  {{ c.comparator }} {{ c.normalizedValue }} {{ c.normalizedUnit }} ·
                  {{ c.sourceDocumentName }}, page {{ c.sourcePdfPage ?? 'not stated' }}
                </p>
                <blockquote class="mt-2 rounded-md bg-surface-raised p-3 text-sm text-text">
                  {{ c.sourceExcerpt }}
                </blockquote>
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class StaffCandidatesPage implements OnInit {
  private readonly api = inject(StaffApi);

  protected readonly statuses = REVIEW_STATUSES;
  protected readonly tone = reviewTone;
  protected readonly status = signal('');
  protected readonly view = createLoader(() =>
    this.api.ruleCandidates({ page: 1, pageSize: 50, status: this.status() }),
  );

  ngOnInit(): void {
    this.view.load();
  }

  protected setStatus(value: string): void {
    this.status.set(value);
    this.view.load();
  }
}
