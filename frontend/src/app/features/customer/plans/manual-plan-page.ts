import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, of, throwError } from 'rxjs';
import { AppError } from '../../../core/api/app-error';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { ErrorState } from '../../../shared/ui/states/error-state';
import { Skeleton } from '../../../shared/ui/skeleton/skeleton';
import { CustomerApi, LandGeometry, RequirementsSnapshot } from '../customer-api';
import {
  DEFAULT_DEPTH_M,
  DEFAULT_WALL_THICKNESS_M,
  ManualRoomDraft,
  buildManualGeometry,
  draftFloor,
  draftProblems,
  draftsFromRequirements,
} from './manual-plan';
import { ManualPlanFailure, manualPlanFailure } from './manual-plan-messages';
import { PlanCanvas } from './plan-canvas';

/**
 * Starts a manual plan. The person sets each room's width and the shared depth; the server checks the
 * result against the land and the requirements (`POST …/plans/manual`) and, when it accepts, the same
 * plan editor opens so every further change goes through preview, validation and apply.
 */
@Component({
  selector: 'bm-manual-plan-page',
  imports: [FormsModule, RouterLink, Button, FormAlert, ErrorState, Skeleton, PlanCanvas],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="['/app/projects', id(), 'generation']" class="text-sm">Back to layouts</a>
    <header class="mt-5 border-b border-border pb-6">
      <h1 class="text-3xl text-text">Draw your own layout</h1>
      <p class="mt-2 max-w-3xl text-muted">
        Set the size of each room. The planner checks the layout against your land boundary and your
        requirements, then opens it in the plan editor. This is a preliminary planning layout, not
        an approved building drawing.
      </p>
    </header>
    @if (loading()) {
      <div class="mt-8"><bm-skeleton height="24rem" /></div>
    } @else if (error(); as failure) {
      <div class="mt-8"><bm-error-state [error]="failure" (retry)="load()" /></div>
    } @else if (!land() || !requirements()) {
      <section class="mt-8 border-y border-border py-10">
        <h2 class="text-xl text-text">Planning prerequisites are incomplete</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted">
          A manual plan needs a confirmed land boundary and saved requirements. Nothing is drawn for
          you until both exist.
        </p>
        <ul class="mt-5 space-y-3 text-sm">
          <li>
            {{ land() ? 'Complete' : 'Required' }} · Confirmed land
            @if (!land()) {
              <a class="ml-3" [routerLink]="['/app/projects', id(), 'land']"
                >Complete land boundary</a
              >
            }
          </li>
          <li>
            {{ requirements() ? 'Complete' : 'Required' }} · Requirements
            @if (!requirements()) {
              <a class="ml-3" [routerLink]="['/app/projects', id(), 'requirements']"
                >Create home requirements</a
              >
            }
          </li>
        </ul>
      </section>
    } @else {
      <div class="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section>
          <h2 class="text-xl text-text">Your draft · not saved</h2>
          <p class="mt-2 text-sm text-muted">
            Rooms sit side by side from the lower-left corner of your land. You can move and reshape
            everything in the editor afterwards.
          </p>
          <div class="mt-5">
            <bm-plan-canvas [floor]="floor()" label="Draft of your layout" />
          </div>
        </section>
        <aside class="border-l border-border pl-6">
          <h2 class="text-xl text-text">Rooms</h2>
          <ul class="mt-4 divide-y divide-border border-y border-border">
            @for (room of rooms(); track room.key; let i = $index) {
              <li class="py-3">
                <label class="flex items-center justify-between gap-4 text-sm text-text">
                  <span>{{ room.name }} width (m)</span>
                  <input
                    class="h-10 w-24 rounded-md border border-border bg-surface px-3 text-right text-text tabular-nums"
                    type="number"
                    min="0.5"
                    step="0.1"
                    [ngModel]="room.width"
                    (ngModelChange)="setWidth(i, $event)"
                  />
                </label>
              </li>
            }
          </ul>
          <label class="mt-5 flex items-center justify-between gap-4 text-sm text-text">
            <span>Depth of every room (m)</span>
            <input
              class="h-10 w-24 rounded-md border border-border bg-surface px-3 text-right text-text tabular-nums"
              type="number"
              min="0.5"
              step="0.1"
              [ngModel]="depth()"
              (ngModelChange)="depth.set(+$event)"
            />
          </label>
          <label class="mt-3 flex items-center justify-between gap-4 text-sm text-text">
            <span>Wall thickness (m)</span>
            <input
              class="h-10 w-24 rounded-md border border-border bg-surface px-3 text-right text-text tabular-nums"
              type="number"
              min="0.05"
              step="0.01"
              [ngModel]="thickness()"
              (ngModelChange)="thickness.set(+$event)"
            />
          </label>
          @if (problems().length) {
            <ul class="mt-4 space-y-1 text-sm text-danger" role="alert">
              @for (problem of problems(); track problem) {
                <li>{{ problem }}</li>
              }
            </ul>
          }
          @if (failure(); as problem) {
            <div class="mt-5">
              <bm-form-alert tone="error" [heading]="problem.heading" [message]="problem.message" />
              @if (problem.reload) {
                <button
                  class="mt-3"
                  bmButton
                  size="sm"
                  variant="secondary"
                  type="button"
                  (click)="load()"
                >
                  Reload land and requirements
                </button>
              }
            </div>
          }
          <button
            class="mt-6"
            bmButton
            type="button"
            [disabled]="problems().length > 0"
            [loading]="saving()"
            (click)="save()"
          >
            Check and open in the editor
          </button>
          <p class="mt-3 text-sm text-muted">
            Nothing is saved as your plan until the planner accepts this layout.
          </p>
        </aside>
      </div>
    }
  `,
})
export class ManualPlanPage {
  readonly id = input.required<string>();
  private readonly api = inject(CustomerApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly land = signal<LandGeometry | null>(null);
  protected readonly requirements = signal<RequirementsSnapshot | null>(null);
  protected readonly rooms = signal<readonly ManualRoomDraft[]>([]);
  protected readonly depth = signal(DEFAULT_DEPTH_M);
  protected readonly thickness = signal(DEFAULT_WALL_THICKNESS_M);
  protected readonly loading = signal(true);
  protected readonly error = signal<AppError | null>(null);
  protected readonly saving = signal(false);
  protected readonly failure = signal<ManualPlanFailure | null>(null);

  protected readonly settings = computed(() => ({
    depth: this.depth(),
    wallThickness: this.thickness(),
  }));
  protected readonly problems = computed(() => draftProblems(this.rooms(), this.settings()));
  private readonly geometry = computed(() => {
    const land = this.land();
    const requirements = this.requirements();
    if (!land || !requirements || this.problems().length) return null;
    return buildManualGeometry({
      projectId: this.id(),
      landRevisionId: land.landRevisionId,
      requirementsRevisionId: requirements.revisionId,
      coordinateSystem: land.coordinateSystem,
      exterior: land.exterior,
      rooms: this.rooms(),
      settings: this.settings(),
    });
  });
  /** Ids change on every build, so the canvas redraws from a stable copy while the inputs are unchanged. */
  protected readonly floor = computed(() => {
    const g = this.geometry();
    return g ? draftFloor(g) : undefined;
  });

  constructor() {
    queueMicrotask(() => this.load());
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.failure.set(null);
    const orNull = (error: AppError) =>
      error.kind === 'not-found' ? of(null) : throwError(() => error);
    forkJoin({
      land: this.api.getLand(this.id()).pipe(catchError(orNull)),
      requirements: this.api.getRequirements(this.id()).pipe(catchError(orNull)),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ land, requirements }) => {
          this.land.set(land);
          this.requirements.set(requirements);
          this.rooms.set(draftsFromRequirements(requirements?.groundFloorRooms ?? []));
          this.loading.set(false);
        },
        error: (error: AppError) => {
          this.error.set(error);
          this.loading.set(false);
        },
      });
  }

  protected setWidth(index: number, value: number | null): void {
    this.rooms.update((rooms) =>
      rooms.map((room, i) => (i === index ? { ...room, width: Number(value) } : room)),
    );
  }

  protected save(): void {
    const geometry = this.geometry();
    if (!geometry || this.saving()) return;
    this.saving.set(true);
    this.failure.set(null);
    this.api
      .createManualPlan(this.id(), geometry, 'Manual 2D draft floor plan')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (plan) =>
          void this.router.navigate(['/app/projects', this.id(), 'plans', plan.planId]),
        error: (error: AppError) => {
          this.failure.set(manualPlanFailure(error));
          this.saving.set(false);
        },
      });
  }
}
