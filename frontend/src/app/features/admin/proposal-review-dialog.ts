import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';
import { AdminProposal } from './admin-api';

export interface ProposalReviewResult {
  readonly approve: boolean;
  readonly note?: string;
}

/** Pretty-prints a proposal payload; shows the raw text when it is not valid JSON. */
export function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/** Shows what a staff member proposes and lets an admin approve or reject it with an optional note. */
@Component({
  selector: 'bm-proposal-review-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Review proposal" titleId="proposal-review-title">
      <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt class="text-muted">Module</dt>
        <dd class="text-text">{{ data.proposal.module }}</dd>
        <dt class="text-muted">Target</dt>
        <dd class="text-text">{{ data.proposal.targetType }} · {{ data.proposal.targetKey }}</dd>
        <dt class="text-muted">Change</dt>
        <dd class="text-text">{{ data.proposal.changeType }}</dd>
        <dt class="text-muted">Based on version</dt>
        <dd class="text-text">{{ data.proposal.baseVersion ?? 'none' }}</dd>
      </dl>
      <p class="mt-4 text-sm font-medium text-text">Proposed value</p>
      <pre class="mt-1 max-h-48 overflow-auto rounded-md bg-surface-raised p-3 text-xs text-text">{{
        payload()
      }}</pre>
      <label class="mt-4 block text-sm font-medium text-text" for="proposal-note"
        >Note (optional, recorded in the audit log)</label
      >
      <textarea
        id="proposal-note"
        rows="3"
        maxlength="1000"
        class="mt-1.5 w-full rounded-md border border-border-strong bg-surface-raised p-3 text-text"
        (input)="note.set($any($event.target).value)"
      ></textarea>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton variant="danger" type="button" (click)="decide(false)">Reject</button>
        <button bmButton type="button" (click)="decide(true)">Approve</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class ProposalReviewDialog {
  protected readonly data = inject<{ proposal: AdminProposal }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ProposalReviewResult>>(DialogRef);
  protected readonly note = signal('');
  protected readonly payload = computed(() => prettyJson(this.data.proposal.payloadJson));

  protected decide(approve: boolean): void {
    const note = this.note().trim();
    this.ref.close(note ? { approve, note } : { approve });
  }
}
