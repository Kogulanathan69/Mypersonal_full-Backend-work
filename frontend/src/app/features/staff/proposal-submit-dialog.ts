import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';
import { ProposalInput } from './staff-api';
import { PROPOSAL_TARGETS } from './staff.contracts';

export interface ProposalDialogData {
  /** Modules the staff member holds. Only targets owned by these can be proposed. */
  readonly modules: readonly string[];
  /** Pre-fills the form, for example "propose a change" on a policy row. */
  readonly prefill?: {
    readonly targetType: string;
    readonly changeType?: 'CREATE' | 'UPDATE' | 'DELETE';
    readonly targetKey?: string;
    readonly baseVersion?: number;
    readonly payload?: unknown;
  };
}

type Change = 'CREATE' | 'UPDATE' | 'DELETE';

/**
 * Propose a change. Staff never save directly: this creates a proposal that an admin approves or
 * rejects, and the wording says so.
 */
@Component({
  selector: 'bm-proposal-submit-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Propose a change" titleId="proposal-submit-title">
      <p>
        This sends a proposal for admin approval. Nothing changes until an admin approves it, and it
        can be withdrawn while it is pending.
      </p>

      @if (targets().length === 0) {
        <p class="mt-4 text-warning" role="status">
          None of your assigned modules lets you propose changes.
        </p>
      } @else {
        <label class="mt-4 block text-sm font-medium text-text" for="proposal-target"
          >What do you want to change?</label
        >
        <select
          id="proposal-target"
          class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
          [value]="targetType()"
          (change)="setTarget($any($event.target).value)"
        >
          @for (t of targets(); track t.targetType) {
            <option [value]="t.targetType">{{ t.label }}</option>
          }
        </select>

        <label class="mt-4 block text-sm font-medium text-text" for="proposal-change"
          >Kind of change</label
        >
        <select
          id="proposal-change"
          class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
          [value]="changeType()"
          (change)="changeType.set($any($event.target).value)"
        >
          @for (c of target()?.changes ?? []; track c) {
            <option [value]="c">{{ changeLabel(c) }}</option>
          }
        </select>

        <label class="mt-4 block text-sm font-medium text-text" for="proposal-key">Key</label>
        <input
          id="proposal-key"
          type="text"
          autocomplete="off"
          aria-describedby="proposal-key-hint"
          class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
          [value]="key()"
          (input)="key.set($any($event.target).value)"
        />
        <p id="proposal-key-hint" class="mt-1 text-xs text-subtle">{{ target()?.keyHint }}</p>

        @if (changeType() !== 'CREATE') {
          <label class="mt-4 block text-sm font-medium text-text" for="proposal-base"
            >Based on version</label
          >
          <input
            id="proposal-base"
            type="number"
            min="0"
            step="1"
            class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
            [value]="baseVersion()"
            (input)="baseVersion.set($any($event.target).value)"
          />
          <p class="mt-1 text-xs text-subtle">
            The version you looked at. If the record changes first, the proposal becomes stale.
          </p>
        }

        @if (changeType() !== 'DELETE') {
          <label class="mt-4 block text-sm font-medium text-text" for="proposal-payload"
            >Proposed value (JSON)</label
          >
          <textarea
            id="proposal-payload"
            rows="6"
            spellcheck="false"
            aria-describedby="proposal-payload-error"
            class="mt-1.5 w-full rounded-md border bg-surface-raised p-3 font-mono text-sm text-text"
            [class.border-danger]="payloadError()"
            [class.border-border-strong]="!payloadError()"
            [attr.aria-invalid]="payloadError() ? 'true' : null"
            [value]="payload()"
            (input)="payload.set($any($event.target).value)"
          ></textarea>
          <p id="proposal-payload-error" class="mt-1 min-h-5 text-sm text-danger" role="alert">
            {{ payloadError() }}
          </p>
        }
      }

      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" [disabled]="!valid()" (click)="submit()">
          Submit for admin approval
        </button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class ProposalSubmitDialog {
  protected readonly data = inject<ProposalDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ProposalInput>>(DialogRef);

  protected readonly targets = computed(() =>
    PROPOSAL_TARGETS.filter((t) => this.data.modules.includes(t.module)),
  );
  protected readonly targetType = signal(
    this.data.prefill?.targetType ??
      PROPOSAL_TARGETS.find((t) => this.data.modules.includes(t.module))?.targetType ??
      '',
  );
  protected readonly target = computed(() =>
    this.targets().find((t) => t.targetType === this.targetType()),
  );
  protected readonly changeType = signal<Change>(this.data.prefill?.changeType ?? 'CREATE');
  protected readonly key = signal(this.data.prefill?.targetKey ?? '');
  protected readonly baseVersion = signal(
    this.data.prefill?.baseVersion === undefined ? '' : String(this.data.prefill.baseVersion),
  );
  protected readonly payload = signal(
    this.data.prefill?.payload === undefined
      ? ''
      : JSON.stringify(this.data.prefill.payload, null, 2),
  );

  protected readonly payloadError = computed(() => {
    const raw = this.payload().trim();
    if (this.changeType() === 'DELETE' || raw === '') return '';
    try {
      JSON.parse(raw);
      return '';
    } catch {
      return 'The proposed value is not valid JSON.';
    }
  });

  protected readonly valid = computed(() => {
    const target = this.target();
    if (!target || !target.changes.includes(this.changeType())) return false;
    if (this.key().trim() === '' || this.key().trim().length > 128) return false;
    if (this.changeType() !== 'CREATE' && !/^\d+$/.test(this.baseVersion().trim())) return false;
    if (this.changeType() !== 'DELETE')
      return this.payload().trim() !== '' && this.payloadError() === '';
    return true;
  });

  protected changeLabel(change: string): string {
    return change === 'CREATE' ? 'Create' : change === 'UPDATE' ? 'Update' : 'Delete';
  }

  protected setTarget(targetType: string): void {
    this.targetType.set(targetType);
    const allowed = this.targets().find((t) => t.targetType === targetType)?.changes ?? [];
    if (!allowed.includes(this.changeType())) this.changeType.set(allowed[0] ?? 'CREATE');
  }

  protected submit(): void {
    const target = this.target();
    if (!target || !this.valid()) return;
    const change = this.changeType();
    this.ref.close({
      module: target.module,
      targetType: target.targetType,
      targetKey: this.key().trim(),
      changeType: change,
      ...(change === 'CREATE' ? {} : { baseVersion: Number(this.baseVersion().trim()) }),
      ...(change === 'DELETE' ? {} : { payload: JSON.parse(this.payload()) as unknown }),
    });
  }
}
