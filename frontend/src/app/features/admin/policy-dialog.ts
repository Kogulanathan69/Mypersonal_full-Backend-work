import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';
import { AdminPolicy } from './admin-api';
import { prettyJson } from './proposal-review-dialog';

/** Same rule as the backend (`^[a-z0-9][a-z0-9_.-]{2,63}$`). */
export const POLICY_KEY = /^[a-z0-9][a-z0-9_.-]{2,63}$/;

export interface PolicyDialogResult {
  readonly key: string;
  readonly value: unknown;
  /** Set when editing an existing policy; omitted when creating one. */
  readonly expectedVersion?: number;
}

/** Create or edit a system policy. The value is JSON and is validated before it is sent. */
@Component({
  selector: 'bm-policy-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell
      [heading]="data.policy ? 'Edit policy' : 'Add a policy'"
      titleId="policy-dialog-title"
    >
      <label class="block text-sm font-medium text-text" for="policy-key">Key</label>
      <input
        id="policy-key"
        type="text"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border bg-surface-raised px-3.5 text-text disabled:opacity-60"
        [class.border-danger]="keyError()"
        [class.border-border-strong]="!keyError()"
        [disabled]="!!data.policy"
        [value]="key()"
        [attr.aria-invalid]="keyError() ? 'true' : null"
        aria-describedby="policy-key-hint"
        (input)="key.set($any($event.target).value)"
      />
      <p
        id="policy-key-hint"
        class="mt-1 text-xs"
        [class.text-danger]="keyError()"
        [class.text-subtle]="!keyError()"
      >
        3 to 64 lowercase letters, digits, dots, dashes or underscores.
      </p>

      <label class="mt-4 block text-sm font-medium text-text" for="policy-value"
        >Value (JSON)</label
      >
      <textarea
        id="policy-value"
        rows="8"
        spellcheck="false"
        class="mt-1.5 w-full rounded-md border bg-surface-raised p-3 font-mono text-sm text-text"
        [class.border-danger]="valueError()"
        [class.border-border-strong]="!valueError()"
        [attr.aria-invalid]="valueError() ? 'true' : null"
        aria-describedby="policy-value-error"
        [value]="text()"
        (input)="text.set($any($event.target).value)"
      ></textarea>
      <p id="policy-value-error" class="mt-1 min-h-5 text-sm text-danger" role="alert">
        {{ valueError() }}
      </p>
      @if (data.policy; as p) {
        <p class="mt-2 text-xs text-muted">
          Version {{ p.version }}. Saving fails if someone else changed it first.
        </p>
      }

      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" [disabled]="!valid()" (click)="save()">Save policy</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class PolicyDialog {
  protected readonly data = inject<{ policy?: AdminPolicy }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<PolicyDialogResult>>(DialogRef);

  protected readonly key = signal(this.data.policy?.key ?? '');
  protected readonly text = signal(this.data.policy ? prettyJson(this.data.policy.valueJson) : '');

  protected readonly keyError = computed(() =>
    this.key() !== '' && !POLICY_KEY.test(this.key()) ? 'Invalid key' : '',
  );
  protected readonly valueError = computed(() => {
    const raw = this.text().trim();
    if (raw === '') return '';
    try {
      JSON.parse(raw);
      return '';
    } catch {
      return 'The value is not valid JSON.';
    }
  });
  protected readonly valid = computed(
    () => POLICY_KEY.test(this.key()) && this.text().trim() !== '' && this.valueError() === '',
  );

  protected save(): void {
    if (!this.valid()) return;
    const policy = this.data.policy;
    this.ref.close({
      key: this.key(),
      value: JSON.parse(this.text()),
      ...(policy ? { expectedVersion: policy.version } : {}),
    });
  }
}
