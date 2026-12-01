import { DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';

export interface VerifyResult {
  readonly reviewReference: string;
  readonly note?: string;
}

export interface PublishResult {
  readonly constraintKey: string;
  readonly ruleSetVersion: string;
  readonly note?: string;
}

/** Verify a candidate rule. This records a qualified human review; it does not make it a regulation by itself. */
@Component({
  selector: 'bm-verify-candidate-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Verify this rule" titleId="verify-candidate-title">
      <p>
        Confirm that a qualified reviewer checked this rule against its source. Verifying does not
        publish it. Publishing is a separate proposal that an admin approves.
      </p>
      <label class="mt-4 block text-sm font-medium text-text" for="verify-reference"
        >Review reference <span class="text-accent">*</span></label
      >
      <input
        id="verify-reference"
        type="text"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="reference()"
        (input)="reference.set($any($event.target).value)"
      />
      <label class="mt-4 block text-sm font-medium text-text" for="verify-note"
        >Note (optional)</label
      >
      <textarea
        id="verify-note"
        rows="3"
        class="mt-1.5 w-full rounded-md border border-border-strong bg-surface-raised p-3 text-text"
        (input)="note.set($any($event.target).value)"
      ></textarea>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" [disabled]="!valid()" (click)="save()">Verify rule</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class VerifyCandidateDialog {
  protected readonly ref = inject<DialogRef<VerifyResult>>(DialogRef);
  protected readonly reference = signal('');
  protected readonly note = signal('');
  protected readonly valid = computed(() => this.reference().trim() !== '');

  protected save(): void {
    if (!this.valid()) return;
    const note = this.note().trim();
    this.ref.close({
      reviewReference: this.reference().trim(),
      ...(note ? { note } : {}),
    });
  }
}

/** Submit a verified rule as an ordinary publication proposal. */
@Component({
  selector: 'bm-publish-candidate-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Propose publication" titleId="publish-candidate-title">
      <p>
        This creates a proposal on the Proposals page. Nothing is published until an admin approves
        it.
      </p>
      <label class="mt-4 block text-sm font-medium text-text" for="publish-key"
        >Constraint key <span class="text-accent">*</span></label
      >
      <input
        id="publish-key"
        type="text"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="key()"
        (input)="key.set($any($event.target).value)"
      />
      <label class="mt-4 block text-sm font-medium text-text" for="publish-version"
        >Rule set version <span class="text-accent">*</span></label
      >
      <input
        id="publish-version"
        type="text"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="version()"
        (input)="version.set($any($event.target).value)"
      />
      <label class="mt-4 block text-sm font-medium text-text" for="publish-note"
        >Note (optional)</label
      >
      <textarea
        id="publish-note"
        rows="3"
        class="mt-1.5 w-full rounded-md border border-border-strong bg-surface-raised p-3 text-text"
        (input)="note.set($any($event.target).value)"
      ></textarea>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" [disabled]="!valid()" (click)="save()">
          Create proposal
        </button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class PublishCandidateDialog {
  protected readonly ref = inject<DialogRef<PublishResult>>(DialogRef);
  protected readonly key = signal('');
  protected readonly version = signal('');
  protected readonly note = signal('');
  protected readonly valid = computed(
    () => this.key().trim() !== '' && this.version().trim() !== '',
  );

  protected save(): void {
    if (!this.valid()) return;
    const note = this.note().trim();
    this.ref.close({
      constraintKey: this.key().trim(),
      ruleSetVersion: this.version().trim(),
      ...(note ? { note } : {}),
    });
  }
}
