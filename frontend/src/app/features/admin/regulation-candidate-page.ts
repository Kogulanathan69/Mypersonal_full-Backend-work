import { Dialog } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, firstValueFrom, take } from 'rxjs';
import { AppError } from '../../core/api/app-error';
import { ToastService } from '../../core/feedback/toast.service';
import { toAppError } from '../../core/http/error-mapping';
import { Badge } from '../../shared/ui/badge/badge';
import { Button } from '../../shared/ui/button/button';
import { ConfirmService } from '../../shared/ui/dialog/confirm.service';
import { Skeleton } from '../../shared/ui/skeleton/skeleton';
import { ErrorState } from '../../shared/ui/states/error-state';
import { AdminFailure } from './admin-failure';
import { createLoader } from './loader';
import { RegulationApi, RuleCandidate } from './regulation-api';
import { RegulationBanner } from './regulation-banner';
import {
  PublishCandidateDialog,
  PublishResult,
  VerifyCandidateDialog,
  VerifyResult,
} from './regulation-dialogs';
import { canPropose, canReview, reviewTone } from './regulation-status';

/** True when a JSON list column holds at least one entry. */
const hasEntries = (json: string): boolean => {
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value)
      ? value.length > 0
      : value !== null && typeof value === 'object' && Object.keys(value).length > 0;
  } catch {
    return json.trim() !== '' && json.trim() !== '[]';
  }
};

/** One rule candidate with its source page and excerpt, and the review actions. */
@Component({
  selector: 'bm-admin-regulation-candidate',
  imports: [RouterLink, AdminFailure, Badge, Button, ErrorState, RegulationBanner, Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text-sm"><a routerLink="/admin/regulations/candidates">← Rule candidates</a></p>

    @if (view.error(); as loadError) {
      <bm-error-state class="mt-6" [error]="loadError" (retry)="view.load()" />
    } @else if (view.loading() && !view.data()) {
      <bm-skeleton class="mt-6 block" [lines]="6" />
    } @else if (view.data(); as c) {
      <header
        class="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-6"
      >
        <div>
          <h1 class="text-3xl leading-tight font-semibold text-text">{{ c.ruleKey }}</h1>
          <p class="mt-1 text-sm text-muted">
            {{ c.category }} · {{ c.ruleType }} · extracted by {{ c.extractionMethod }}
          </p>
        </div>
        <bm-badge [tone]="tone(c.reviewStatus)">{{ c.reviewStatus }}</bm-badge>
      </header>

      <bm-regulation-banner class="mt-6 block" />

      <bm-admin-failure class="mt-6 block" [error]="failure()" (reload)="reload()" />

      @if (proposalId(); as id) {
        <p class="mt-6 text-success" role="status">
          Publication proposal created. Another admin approves it on the
          <a routerLink="/admin/proposals">Proposals page</a>; you cannot review a proposal you
          submitted. Reference {{ id }}.
        </p>
      }

      <section class="mt-8" aria-labelledby="rule-heading">
        <h2 id="rule-heading" class="text-lg font-semibold text-text">The rule</h2>
        <p class="mt-2 text-text">{{ c.description }}</p>
        <dl class="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
          <dt class="text-muted">Requirement</dt>
          <dd class="text-text">
            {{ c.comparator }} {{ c.normalizedValue }} {{ c.normalizedUnit }}
          </dd>
          <dt class="text-muted">As written</dt>
          <dd class="text-text">{{ c.originalValue }} {{ c.originalUnit }}</dd>
          <dt class="text-muted">Jurisdiction</dt>
          <dd class="text-text">
            {{ c.jurisdictionId || 'Not resolved' }} ({{ c.jurisdictionStatus }})
          </dd>
          <dt class="text-muted">Zone</dt>
          <dd class="text-text">{{ c.zone || 'Not stated' }}</dd>
          <dt class="text-muted">Legally verified</dt>
          <dd class="text-text">{{ c.legalStatusVerified ? 'Yes' : 'No' }}</dd>
        </dl>
        @if (conflicts(c)) {
          <p class="mt-3 text-sm text-warning" role="status">
            This rule conflicts with other extracted rules. Resolve the conflict before verifying.
          </p>
        }
        @if (c.jurisdictionStatus !== 'DOCUMENT_SUPPORTED') {
          <p class="mt-3 text-sm text-warning" role="status">
            The document does not support a jurisdiction for this rule, so it cannot be verified
            yet.
          </p>
        }
      </section>

      <section class="mt-8" aria-labelledby="source-heading">
        <h2 id="source-heading" class="text-lg font-semibold text-text">Source</h2>
        <p class="mt-2 text-sm text-muted">
          {{ c.sourceDocumentName }} · page
          <span class="text-text">{{ c.sourcePdfPage ?? 'not stated' }}</span>
          @if (c.sourceClause) {
            · clause <span class="text-text">{{ c.sourceClause }}</span>
          }
        </p>
        <blockquote class="mt-3 rounded-md bg-surface-raised p-4 text-text">
          {{ c.sourceExcerpt }}
        </blockquote>
      </section>

      @if (c.reviewReference || c.reviewNote) {
        <section class="mt-8" aria-labelledby="review-heading">
          <h2 id="review-heading" class="text-lg font-semibold text-text">Review</h2>
          <p class="mt-2 text-sm text-muted">
            @if (c.reviewReference) {
              Reference <span class="text-text">{{ c.reviewReference }}</span>.
            }
            @if (c.reviewNote) {
              {{ c.reviewNote }}
            }
          </p>
        </section>
      }

      <section class="mt-8" aria-labelledby="actions-heading">
        <h2 id="actions-heading" class="text-lg font-semibold text-text">Decide</h2>
        <div class="mt-3 flex flex-wrap gap-3">
          @if (canVerify(c)) {
            <button bmButton type="button" [disabled]="busy()" (click)="verify(c)">Verify</button>
          }
          @if (reviewable(c)) {
            <button bmButton variant="danger" type="button" [disabled]="busy()" (click)="reject(c)">
              Reject
            </button>
          }
          @if (proposable(c)) {
            <button
              bmButton
              variant="secondary"
              type="button"
              [disabled]="busy()"
              (click)="propose(c)"
            >
              Propose publication
            </button>
          }
          @if (!reviewable(c) && !proposable(c)) {
            <p class="text-sm text-muted">
              No decision is possible for a {{ c.reviewStatus }} candidate.
            </p>
          }
        </div>
      </section>
    }
  `,
})
export class AdminRegulationCandidatePage implements OnInit {
  /** Route parameter `:candidateId`. */
  readonly candidateId = input.required<string>();
  private readonly api = inject(RegulationApi);
  private readonly dialog = inject(Dialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);

  protected readonly tone = reviewTone;
  protected readonly reviewable = (c: RuleCandidate): boolean => canReview(c.reviewStatus);
  protected readonly proposable = (c: RuleCandidate): boolean => canPropose(c.reviewStatus);
  protected readonly conflicts = (c: RuleCandidate): boolean => hasEntries(c.conflictIdsJson);
  protected readonly busy = signal(false);
  protected readonly failure = signal<AppError | null>(null);
  protected readonly proposalId = signal<string | null>(null);
  protected readonly view = createLoader(() => this.api.candidate(this.candidateId()));

  ngOnInit(): void {
    this.view.load();
  }

  protected canVerify(c: RuleCandidate): boolean {
    return c.reviewStatus === 'PENDING_REVIEW' || c.reviewStatus === 'NEEDS_CORRECTION';
  }

  protected reload(): void {
    this.failure.set(null);
    this.view.load();
  }

  protected async verify(c: RuleCandidate): Promise<void> {
    const ref = this.dialog.open<VerifyResult>(VerifyCandidateDialog, {
      ariaLabelledBy: 'verify-candidate-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const result = await firstValueFrom(ref.closed);
    if (!result) return;
    this.run(
      this.api.verify(c.id, c.rowVersion, result.reviewReference, result.note),
      'Rule verified. It is not published.',
    );
  }

  protected async reject(c: RuleCandidate): Promise<void> {
    const reason = await this.confirm.confirmWithReason({
      title: 'Reject this rule?',
      message: 'A rejected rule cannot be verified or published.',
      confirmLabel: 'Reject rule',
      tone: 'danger',
      reason: { label: 'Why is it rejected?', minLength: 5 },
    });
    if (reason === null) return;
    this.run(this.api.reject(c.id, c.rowVersion, reason), 'Rule rejected');
  }

  protected async propose(c: RuleCandidate): Promise<void> {
    const ref = this.dialog.open<PublishResult>(PublishCandidateDialog, {
      ariaLabelledBy: 'publish-candidate-title',
      restoreFocus: true,
      backdropClass: 'bm-dialog-backdrop',
    });
    const result = await firstValueFrom(ref.closed);
    if (!result || this.busy()) return;
    this.busy.set(true);
    this.failure.set(null);
    this.api
      .proposePublication(c.id, result.constraintKey, result.ruleSetVersion, result.note)
      .pipe(take(1))
      .subscribe({
        next: (id) => {
          this.busy.set(false);
          this.proposalId.set(id);
          this.toast.success('Publication proposal created');
        },
        error: (e: unknown) => {
          this.busy.set(false);
          this.failure.set(toAppError(e));
        },
      });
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
