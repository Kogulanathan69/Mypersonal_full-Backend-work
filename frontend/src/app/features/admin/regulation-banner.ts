import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Shown on every regulation review screen. Extracted rules are unverified drafts, never regulations. */
@Component({
  selector: 'bm-regulation-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside
      class="rounded-lg border border-warning/60 bg-surface p-4"
      aria-label="Regulation review notice"
    >
      <p class="font-semibold text-warning">Synthetic data only until STEP 8B is approved</p>
      <p class="mt-1 text-sm text-muted">
        These documents and rules are synthetic test material, not real regulations. Extracted
        candidates are unverified drafts: they need a qualified legal review before anything can be
        published, and BuildMind makes no claim that any rule is official or approved.
      </p>
    </aside>
  `,
})
export class RegulationBanner {}
