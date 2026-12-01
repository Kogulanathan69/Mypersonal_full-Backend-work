import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AppError } from '../../core/api/app-error';
import { ErrorState } from '../../shared/ui/states/error-state';
import { ArchitectApi, ArchitectDashboard } from './architect-api';

@Component({
  selector: 'bm-architect-dashboard',
  imports: [RouterLink, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<header class="border-b border-border pb-6">
      <p class="text-xs font-semibold tracking-[.18em] text-accent uppercase">
        Professional workspace
      </p>
      <h1 class="mt-2 text-3xl text-text">Architect dashboard</h1>
    </header>
    @if (error(); as failure) {
      <bm-error-state class="mt-8" [error]="failure" (retry)="load()" />
    } @else if (data(); as d) {
      <section class="mt-8 grid gap-8 md:grid-cols-[1fr_2fr]">
        <div>
          <p class="text-sm text-muted">Verified profile</p>
          <h2 class="mt-2 text-2xl text-text">{{ d.profile.displayName }}</h2>
          <p class="mt-2 text-sm text-muted">
            {{ d.profile.registrationNumber || 'No registration number supplied' }} ·
            {{ d.profile.verificationStatus }}
          </p>
        </div>
        <div
          class="grid grid-cols-2 divide-x divide-border border-y border-border py-6 text-center"
        >
          <div>
            <strong class="text-4xl text-accent">{{ d.pending }}</strong>
            <p class="mt-2 text-sm text-muted">Pending</p>
          </div>
          <div>
            <strong class="text-4xl text-accent">{{ d.accepted }}</strong>
            <p class="mt-2 text-sm text-muted">Accepted</p>
          </div>
        </div>
      </section>
      <a routerLink="/architect/requests" class="mt-8 inline-block text-sm text-accent"
        >Open review requests →</a
      >
    } @else {
      <p class="mt-8 text-muted">Loading verified professional profile…</p>
    }`,
})
export class ArchitectDashboardPage {
  private readonly api = inject(ArchitectApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly data = signal<ArchitectDashboard | null>(null);
  protected readonly error = signal<AppError | null>(null);
  constructor() {
    this.load();
  }
  protected load(): void {
    this.error.set(null);
    this.api
      .dashboard()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => this.data.set(value),
        error: (error: AppError) => this.error.set(error),
      });
  }
}
