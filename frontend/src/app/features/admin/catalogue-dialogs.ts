import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Button } from '../../shared/ui/button/button';
import { DialogShell } from '../../shared/ui/dialog/dialog-shell';
import { prettyJson } from './proposal-review-dialog';

export interface CatalogueDraftResult {
  readonly version: string;
  readonly provenance: string;
  readonly document: Record<string, unknown>;
}

/** Parses text that must be a JSON object. Returns an error message or the parsed value. */
export function parseJsonObject(
  raw: string,
): { error: string } | { value: Record<string, unknown> } {
  if (raw.trim() === '') return { error: '' };
  try {
    const value: unknown = JSON.parse(raw);
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? { value: value as Record<string, unknown> }
      : { error: 'The document must be a JSON object, like { "version": "...", "rooms": [...] }.' };
  } catch {
    return { error: 'The document is not valid JSON.' };
  }
}

/** Import a new DRAFT catalogue version. Values are product preferences, not regulations. */
@Component({
  selector: 'bm-catalogue-draft-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell heading="New catalogue draft" titleId="catalogue-draft-title">
      <p>
        A catalogue lists room and finish <strong>preferences</strong>. It is not a building
        regulation. A draft has no effect until it is published.
      </p>
      <label class="mt-4 block text-sm font-medium text-text" for="cat-version">Version</label>
      <input
        id="cat-version"
        type="text"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="version()"
        (input)="version.set($any($event.target).value)"
      />
      <label class="mt-4 block text-sm font-medium text-text" for="cat-provenance"
        >Provenance (where it comes from, 64 characters at most)</label
      >
      <input
        id="cat-provenance"
        type="text"
        maxlength="64"
        autocomplete="off"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        [value]="provenance()"
        (input)="provenance.set($any($event.target).value)"
      />
      <label class="mt-4 block text-sm font-medium text-text" for="cat-document"
        >Document (JSON object)</label
      >
      <textarea
        id="cat-document"
        rows="8"
        spellcheck="false"
        aria-describedby="cat-document-error"
        class="mt-1.5 w-full rounded-md border bg-surface-raised p-3 font-mono text-sm text-text"
        [class.border-danger]="documentError()"
        [class.border-border-strong]="!documentError()"
        [attr.aria-invalid]="documentError() ? 'true' : null"
        [value]="text()"
        (input)="text.set($any($event.target).value)"
      ></textarea>
      <p id="cat-document-error" class="mt-1 min-h-5 text-sm text-danger" role="alert">
        {{ documentError() }}
      </p>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" [disabled]="!valid()" (click)="save()">Create draft</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class CatalogueDraftDialog {
  protected readonly ref = inject<DialogRef<CatalogueDraftResult>>(DialogRef);
  protected readonly version = signal('');
  protected readonly provenance = signal('');
  protected readonly text = signal('');
  private readonly parsed = computed(() => parseJsonObject(this.text()));
  protected readonly documentError = computed(() => {
    const p = this.parsed();
    return 'error' in p ? p.error : '';
  });
  protected readonly valid = computed(
    () =>
      this.version().trim() !== '' &&
      this.provenance().trim() !== '' &&
      this.provenance().trim().length <= 64 &&
      'value' in this.parsed(),
  );

  protected save(): void {
    const p = this.parsed();
    if (!this.valid() || !('value' in p)) return;
    this.ref.close({
      version: this.version().trim(),
      provenance: this.provenance().trim(),
      document: p.value,
    });
  }
}

/** Read-only view of one catalogue document. */
@Component({
  selector: 'bm-catalogue-view-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell [heading]="'Catalogue ' + data.version" titleId="catalogue-view-title">
      <pre
        class="max-h-80 overflow-auto rounded-md bg-surface-raised p-3 text-xs text-text"
        tabindex="0"
        aria-label="Catalogue document"
        >{{ text }}</pre>
      <ng-container dialogActions>
        <button bmButton type="button" (click)="ref.close()">Close</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class CatalogueViewDialog {
  protected readonly data = inject<{ version: string; document: unknown }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly text = prettyJson(JSON.stringify(this.data.document));
}

/** Publish a draft, optionally from a later date. Resolves to an ISO UTC date, '' for now, or undefined if cancelled. */
@Component({
  selector: 'bm-catalogue-publish-dialog',
  imports: [DialogShell, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <bm-dialog-shell [heading]="'Publish ' + data.version + '?'" titleId="catalogue-publish-title">
      <p>
        Publishing makes this version available to planning. It stays a preference list, never a
        regulation.
      </p>
      <label class="mt-4 block text-sm font-medium text-text" for="cat-effective"
        >Effective from (optional, your local time)</label
      >
      <input
        id="cat-effective"
        type="datetime-local"
        class="mt-1.5 min-h-11 w-full rounded-md border border-border-strong bg-surface-raised px-3.5 text-text"
        (input)="effective.set($any($event.target).value)"
      />
      <p class="mt-1 text-xs text-subtle">Leave empty to publish now.</p>
      <ng-container dialogActions>
        <button bmButton variant="ghost" type="button" (click)="ref.close()">Cancel</button>
        <button bmButton type="button" (click)="publish()">Publish</button>
      </ng-container>
    </bm-dialog-shell>
  `,
})
export class CataloguePublishDialog {
  protected readonly data = inject<{ version: string }>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<string>>(DialogRef);
  protected readonly effective = signal('');

  protected publish(): void {
    const local = this.effective();
    this.ref.close(local ? new Date(local).toISOString() : '');
  }
}
