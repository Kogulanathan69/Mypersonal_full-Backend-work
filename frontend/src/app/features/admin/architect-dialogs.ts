import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';
import { AdminArchitect } from './admin-api';

export interface VerificationResult {
  readonly status: string;
  readonly reference?: string;
}

export interface ListingResult {
  readonly isListed: boolean;
  readonly acceptingRequests: boolean;
}

/**
 * Set an architect's verification. This records what an admin checked; BuildMind does not certify
 * professional registration. VERIFIED needs a reference to the evidence.
 */
@Component({
  selector: 'bm-architect-verification-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Verification" titleId="architect-verification-title">
      <p>
        For <span class="text-text">{{ data.architect.displayName }}</span>. This records what you
        checked. BuildMind does not certify professional registration.
      </p>
      <label class="mt-4 block text-sm font-medium text-text" for="arch-status">Status</label>
      <select
        id="arch-status"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="status()"
        (change)="status.set($any($event.target).value)"
      >
        <option value="UNVERIFIED">Unverified</option>
        <option value="VERIFIED">Verified</option>
        <option value="REJECTED">Rejected</option>
      </select>
      <label class="mt-4 block text-sm font-medium text-text" for="arch-reference">
        Reference to the evidence
        @if (status() === 'VERIFIED') {
          <span class="text-accent">*</span>
        } @else {
          <span class="text-muted">(optional)</span>
        }
      </label>
      <input
        id="arch-reference"
        type="text"
        maxlength="200"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="reference()"
        (input)="reference.set($any($event.target).value)"
      />
      <p class="mt-1 text-xs text-subtle">
        For example the register entry or document you checked (200 characters at most).
      </p>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" [disabled]="!valid()" (click)="save()">
          Save verification
        </button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class ArchitectVerificationDialog {
  protected readonly data = inject<{ architect: AdminArchitect }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<VerificationResult>>(DialogRef);
  protected readonly status = signal(this.data.architect.verificationStatus);
  protected readonly reference = signal(this.data.architect.verificationReference ?? '');
  protected readonly valid = computed(
    () => this.status() !== 'VERIFIED' || this.reference().trim() !== '',
  );

  protected save(): void {
    if (!this.valid()) return;
    const reference = this.reference().trim();
    this.ref.close(reference ? { status: this.status(), reference } : { status: this.status() });
  }
}

/** Directory listing: only a verified architect can be listed. */
@Component({
  selector: 'bm-architect-listing-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Directory listing" titleId="architect-listing-title">
      <p>
        For <span class="text-text">{{ data.architect.displayName }}</span>. Customers see only
        listed architects.
      </p>
      @if (data.architect.verificationStatus !== 'VERIFIED') {
        <p class="mt-3 text-sm text-warning" role="status">
          This architect is not verified, so they cannot be listed yet.
        </p>
      }
      <label class="mt-4 flex min-h-11 items-center gap-3 text-text">
        <input
          type="checkbox"
          class="size-4 accent-accent"
          [checked]="listed()"
          (change)="listed.set($any($event.target).checked)"
        />
        Listed in the directory
      </label>
      <label class="flex min-h-11 items-center gap-3 text-text">
        <input
          type="checkbox"
          class="size-4 accent-accent"
          [checked]="accepting()"
          (change)="accepting.set($any($event.target).checked)"
        />
        Accepting requests
      </label>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button
          bmButton
          type="button"
          (click)="ref.close({ isListed: listed(), acceptingRequests: accepting() })"
        >
          Save listing
        </button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class ArchitectListingDialog {
  protected readonly data = inject<{ architect: AdminArchitect }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<ListingResult>>(DialogRef);
  protected readonly listed = signal(this.data.architect.isListed);
  protected readonly accepting = signal(this.data.architect.acceptingRequests);
}
