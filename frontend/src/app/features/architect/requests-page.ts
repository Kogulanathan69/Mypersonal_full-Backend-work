import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AppError } from '../../core/api/app-error';
import { ErrorState } from '../../shared/ui/states/error-state';
import { ArchitectApi, ArchitectRequest } from './architect-api';

@Component({
  selector: 'bm-architect-requests',
  imports: [RouterLink, ErrorState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<h1 class="text-3xl text-text">Review requests</h1>
    <p class="mt-2 text-muted">
      Only active requests explicitly shared with your verified profile are shown.
    </p>
    @if (error(); as failure) {
      <bm-error-state class="mt-8" [error]="failure" (retry)="load()" />
    } @else {
      <div class="mt-8 divide-y divide-border border-y border-border">
        @for (r of requests(); track r.requestId) {
          <a
            [routerLink]="['/architect/requests', r.requestId]"
            class="grid gap-2 py-5 text-text no-underline md:grid-cols-[1fr_auto]"
            ><div>
              <p class="font-medium">Project {{ r.projectId }}</p>
              <p class="mt-1 text-sm text-muted">Requested {{ r.requestedAtUtc }}</p>
            </div>
            <span class="text-sm text-accent">{{ r.decision || r.requestStatus }}</span></a
          >
        } @empty {
          <p class="py-6 text-sm text-muted">No active review requests.</p>
        }
      </div>
    }`,
})
export class ArchitectRequestsPage {
  private readonly api = inject(ArchitectApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly requests = signal<readonly ArchitectRequest[]>([]);
  protected readonly error = signal<AppError | null>(null);
  constructor() {
    this.load();
  }
  protected load(): void {
    this.error.set(null);
    this.api
      .requests()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => this.requests.set(value),
        error: (error: AppError) => this.error.set(error),
      });
  }
}
