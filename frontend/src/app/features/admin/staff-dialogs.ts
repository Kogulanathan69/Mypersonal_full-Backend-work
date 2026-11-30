import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';

export interface StaffModulesDialogData {
  readonly email: string;
  readonly allModules: readonly string[];
  readonly selected: readonly string[];
}

/** Choose which modules a staff member may view. Resolves to the chosen modules or undefined. */
@Component({
  selector: 'bm-staff-modules-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Staff modules" titleId="staff-modules-title">
      <p>
        Modules <span class="text-text">{{ data.email }}</span> may view. Staff changes are
        proposals that an admin approves.
      </p>
      <fieldset class="mt-4">
        <legend class="sr-only">Modules</legend>
        <ul class="flex max-h-64 flex-col gap-2 overflow-y-auto">
          @for (m of data.allModules; track m) {
            <li>
              <label class="flex min-h-11 items-center gap-3 text-text">
                <input
                  type="checkbox"
                  class="size-4 accent-accent"
                  [checked]="chosen().includes(m)"
                  (change)="toggle(m)"
                />
                {{ m }}
              </label>
            </li>
          }
        </ul>
      </fieldset>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" (click)="ref.close(chosen())">Save modules</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class StaffModulesDialog {
  protected readonly data = inject<StaffModulesDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<readonly string[]>>(DialogRef);
  protected readonly chosen = signal<readonly string[]>([...this.data.selected]);

  protected toggle(module: string): void {
    this.chosen.update((list) =>
      list.includes(module) ? list.filter((m) => m !== module) : [...list, module],
    );
  }
}

export interface TemporaryPasswordDialogData {
  readonly email: string;
  readonly temporaryPassword: string;
}

/**
 * Shows a temporary password exactly once. It lives only in this dialog's data: it is never
 * stored, logged or written to the URL, and closing the dialog discards it.
 */
@Component({
  selector: 'bm-temporary-password-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="Temporary password" titleId="temporary-password-title">
      <p>
        Give this password to <span class="text-text">{{ data.email }}</span> through a secure
        channel. Shown once; the staff member must change it at first sign-in.
      </p>
      <p
        class="mt-4 rounded-md bg-surface-raised p-3 text-center font-mono text-lg break-all text-text select-all"
        data-testid="temporary-password"
      >
        {{ data.temporaryPassword }}
      </p>
      <p class="mt-2 text-sm text-muted" role="status">{{ copyMessage() }}</p>
      <ng-container dialogActions>
        <button bmButton variant="secondary" type="button" (click)="copy()">Copy password</button>
        <button bmButton type="button" (click)="ref.close()">Done</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class TemporaryPasswordDialog {
  protected readonly data = inject<TemporaryPasswordDialogData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly copyMessage = signal('');

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.data.temporaryPassword);
      this.copyMessage.set('Copied to the clipboard.');
    } catch {
      this.copyMessage.set('Could not copy. Select the password and copy it manually.');
    }
  }
}
