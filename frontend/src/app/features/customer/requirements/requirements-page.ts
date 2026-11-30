import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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
import { CustomerApi, RequirementsCatalogue, RequirementsSnapshot } from '../customer-api';
import { DesignMethodCard } from './design-method-card';

interface RoomDraft {
  count: number;
  roomType: string;
  minimum: number;
  maximum: number;
  required: boolean;
}
interface SpaceDraft {
  option: string;
  selected: boolean;
  otherText: string;
  allowsOtherText: boolean;
  maximumLength: number | null;
}

@Component({
  selector: 'bm-requirements-page',
  imports: [FormsModule, RouterLink, Button, FormAlert, ErrorState, Skeleton, DesignMethodCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="['/app/projects', id()]" class="text-sm">Back to project</a>
    <header class="mt-5 border-b border-border pb-6">
      <p class="text-sm font-medium tracking-wider text-accent uppercase">Household brief</p>
      <h1 class="mt-2 text-3xl text-text">Home requirements</h1>
      <p class="mt-2 max-w-3xl text-muted">
        Create or revise the room programme using the project’s authoritative catalogue. BuildMind
        validates every value again on the server.
      </p>
    </header>
    @if (loading()) {
      <div class="mt-8"><bm-skeleton height="24rem" /></div>
    } @else if (error(); as failure) {
      <div class="mt-8"><bm-error-state [error]="failure" (retry)="load()" /></div>
    } @else if (catalogue(); as policy) {
      <div class="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section>
          @if (!snapshot()) {
            <bm-form-alert
              tone="info"
              heading="Create the first requirements revision"
              message="These starting values come from the current server catalogue. Review them before saving."
            />
          }
          @if (catalogueChanged()) {
            <bm-form-alert
              class="mt-5"
              tone="error"
              heading="Catalogue changed"
              message="This revision uses an older catalogue. Review and adopt the current catalogue before creating a compatible revision."
            /><button class="mt-4" bmButton type="button" (click)="adoptCatalogue()">
              Review current catalogue
            </button>
          }
          <fieldset class="mt-7" [disabled]="catalogueChanged()">
            <legend class="text-xl text-text">Building programme</legend>
            <label
              class="mt-5 flex max-w-md items-center justify-between gap-5 border-y border-border py-4"
              ><span class="text-text">Number of floors</span
              ><input
                class="h-11 w-24 rounded-md border border-border bg-surface px-3 text-right text-text"
                type="number"
                [min]="policy.floorCountBounds.minimum"
                [max]="policy.floorCountBounds.maximum"
                [ngModel]="floorCount()"
                (ngModelChange)="setFloors($event)"
            /></label>
            <h2 class="mt-9 text-xl text-text">Ground-floor rooms</h2>
            <div class="mt-4 divide-y divide-border border-y border-border">
              @for (room of rooms(); track room.roomType; let i = $index) {
                <label class="flex items-center justify-between gap-5 py-4"
                  ><span class="text-text"
                    >{{ room.roomType }}
                    @if (room.required) {
                      <small class="text-muted">Required</small>
                    }</span
                  ><span class="flex items-center gap-3 text-xs text-muted"
                    >{{ room.minimum }}–{{ room.maximum
                    }}<input
                      class="h-11 w-24 rounded-md border border-border bg-surface px-3 text-right text-text"
                      type="number"
                      [min]="room.minimum"
                      [max]="room.maximum"
                      [ngModel]="room.count"
                      (ngModelChange)="setCount(i, $event)" /></span
                ></label>
              }
            </div>
            @if (spaces().length) {
              <h2 class="mt-9 text-xl text-text">Additional spaces</h2>
              <div class="mt-4 divide-y divide-border border-y border-border">
                @for (space of spaces(); track space.option; let i = $index) {
                  <div class="py-4">
                    <label class="flex items-center gap-3 text-text"
                      ><input
                        type="checkbox"
                        [ngModel]="space.selected"
                        (ngModelChange)="toggleSpace(i, $event)"
                      />{{ space.option }}</label
                    >
                    @if (space.selected && space.allowsOtherText) {
                      <label class="mt-3 block text-sm text-muted"
                        >Details<input
                          class="mt-1 h-11 w-full rounded-md border border-border bg-surface px-3 text-text"
                          [maxlength]="space.maximumLength ?? 256"
                          [ngModel]="space.otherText"
                          (ngModelChange)="setSpaceText(i, $event)"
                      /></label>
                    }
                  </div>
                }
              </div>
            }
            <bm-design-method-card
              [projectId]="id()"
              [catalogue]="policy"
              [snapshot]="snapshot()"
              [value]="designMethod()"
              (valueChange)="designMethod.set($event)"
              (saved)="snapshot.set($event)"
              (reload)="load()"
            />
          </fieldset>
          @if (validationError(); as message) {
            <bm-form-alert
              class="mt-5"
              tone="error"
              heading="Review requirements"
              [message]="message"
            />
          }
          @if (saveError(); as message) {
            <bm-form-alert
              class="mt-5"
              tone="error"
              heading="Requirements not saved"
              [message]="message"
            />
          }
          @if (saved()) {
            <bm-form-alert
              class="mt-5"
              tone="success"
              message="Requirements saved as a new server revision."
            />
          }
          <div class="mt-6 flex flex-wrap gap-3">
            <button
              bmButton
              type="button"
              [disabled]="catalogueChanged()"
              [loading]="saving()"
              (click)="save(false)"
            >
              Save requirements</button
            ><button
              bmButton
              variant="secondary"
              type="button"
              [disabled]="catalogueChanged()"
              [loading]="saving()"
              (click)="save(true)"
            >
              Save and generate layouts
            </button>
          </div>
        </section>
        <aside class="border-l border-border pl-6">
          <h2 class="text-xl text-text">Catalogue</h2>
          <dl class="mt-5 divide-y divide-border text-sm">
            <div class="pb-3">
              <dt class="text-muted">Version</dt>
              <dd class="mt-1 break-all text-text">{{ policy.version }}</dd>
            </div>
            <div class="py-3">
              <dt class="text-muted">Schema</dt>
              <dd class="mt-1 text-text">{{ policy.schemaVersion }}</dd>
            </div>
            <div class="py-3">
              <dt class="text-muted">Current revision</dt>
              <dd class="mt-1 text-text">{{ snapshot()?.revisionNumber ?? 'Not created' }}</dd>
            </div>
          </dl>
          <p class="mt-6 text-sm text-muted">
            Catalogue rules and ownership checks remain server-controlled. Saving creates an
            immutable revision; it does not overwrite history.
          </p>
        </aside>
      </div>
    }
  `,
})
export class RequirementsPage {
  readonly id = input.required<string>();
  private readonly api = inject(CustomerApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);
  protected readonly snapshot = signal<RequirementsSnapshot | null>(null);
  protected readonly catalogue = signal<RequirementsCatalogue | null>(null);
  protected readonly rooms = signal<RoomDraft[]>([]);
  protected readonly spaces = signal<SpaceDraft[]>([]);
  protected readonly floorCount = signal(1);
  protected readonly designMethod = signal<string | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<AppError | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly validationError = signal<string | null>(null);
  protected readonly saved = signal(false);
  protected readonly catalogueChanged = signal(false);
  constructor() {
    queueMicrotask(() => this.load());
  }
  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    forkJoin({
      catalogue: this.api.getRequirementsCatalogue(this.id()),
      snapshot: this.api
        .getRequirements(this.id())
        .pipe(
          catchError((error: AppError) =>
            error.kind === 'not-found' ? of(null) : throwError(() => error),
          ),
        ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ catalogue, snapshot }) => {
          this.catalogue.set(catalogue);
          this.snapshot.set(snapshot);
          this.catalogueChanged.set(!!snapshot && snapshot.catalogueVersion !== catalogue.version);
          this.populate(catalogue, snapshot);
          this.loading.set(false);
        },
        error: (error: AppError) => {
          this.error.set(error);
          this.loading.set(false);
        },
      });
  }
  private populate(policy: RequirementsCatalogue, data: RequirementsSnapshot | null): void {
    this.floorCount.set(data?.floorCount ?? policy.floorCountBounds.minimum);
    this.rooms.set(
      policy.rooms.map((rule) => ({
        roomType: rule.roomType,
        minimum: rule.bounds.minimum,
        maximum: rule.bounds.maximum,
        required: rule.required,
        count:
          data?.groundFloorRooms.find((room) => room.roomType === rule.roomType)?.count ??
          rule.bounds.minimum,
      })),
    );
    this.spaces.set(
      policy.additionalSpaces.map((rule) => {
        const saved = data?.additionalSpaces.find((space) => space.option === rule.option);
        return {
          option: rule.option,
          selected: !!saved,
          otherText: saved?.otherText ?? '',
          allowsOtherText: rule.allowsOtherText,
          maximumLength: rule.otherTextMaximumLength,
        };
      }),
    );
    this.designMethod.set(data?.designMethod ?? null);
  }
  protected adoptCatalogue(): void {
    const policy = this.catalogue();
    if (policy) {
      this.populate(policy, this.snapshot());
      this.catalogueChanged.set(false);
    }
  }
  protected setFloors(value: number): void {
    const b = this.catalogue()?.floorCountBounds;
    if (b)
      this.floorCount.set(Math.max(b.minimum, Math.min(b.maximum, Number(value) || b.minimum)));
  }
  protected setCount(index: number, value: number): void {
    this.rooms.update((items) =>
      items.map((room, i) =>
        i === index
          ? { ...room, count: Math.max(room.minimum, Math.min(room.maximum, Number(value) || 0)) }
          : room,
      ),
    );
  }
  protected toggleSpace(index: number, selected: boolean): void {
    this.spaces.update((items) =>
      items.map((space, i) =>
        i === index ? { ...space, selected, otherText: selected ? space.otherText : '' } : space,
      ),
    );
  }
  protected setSpaceText(index: number, value: string): void {
    this.spaces.update((items) =>
      items.map((space, i) =>
        i === index
          ? { ...space, otherText: String(value).slice(0, space.maximumLength ?? 256) }
          : space,
      ),
    );
  }
  protected save(continueToGeneration: boolean): void {
    const policy = this.catalogue();
    if (!policy || this.catalogueChanged()) return;
    const missing = this.rooms().find((room) => room.required && room.count < room.minimum);
    if (missing) {
      this.validationError.set(`${missing.roomType} must meet the catalogue minimum.`);
      return;
    }
    if (policy.designMethodRequired && !this.designMethod()) {
      this.validationError.set('Select a design method.');
      return;
    }
    this.validationError.set(null);
    this.saving.set(true);
    this.saved.set(false);
    this.saveError.set(null);
    this.api
      .saveRequirements(this.id(), {
        expectedRevisionId: this.snapshot()?.revisionId ?? null,
        catalogueVersion: policy.version,
        floorCount: this.floorCount(),
        groundFloorRooms: this.rooms().map(({ roomType, count }) => ({ roomType, count })),
        additionalSpaces: this.spaces()
          .filter((space) => space.selected)
          .map((space) => ({
            option: space.option,
            otherText:
              space.allowsOtherText && space.otherText.trim() ? space.otherText.trim() : null,
          })),
        relationships: this.snapshot()?.relationships ?? [],
        designMethod: this.designMethod(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => {
          this.snapshot.set(value);
          this.saving.set(false);
          this.saved.set(true);
          if (continueToGeneration)
            void this.router.navigate(['/app/projects', this.id(), 'generation']);
        },
        error: (error: AppError) => {
          this.saving.set(false);
          this.saveError.set(
            error.kind === 'conflict'
              ? 'Requirements changed in another session. Reload the latest revision before trying again.'
              : error.message,
          );
        },
      });
  }
}
