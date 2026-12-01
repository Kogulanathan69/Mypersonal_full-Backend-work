import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  InjectionToken,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AppError } from '../../../core/api/app-error';
import { RuntimeConfigService } from '../../../core/config/runtime-config.service';
import { Button } from '../../../shared/ui/button/button';
import { FormAlert } from '../../../shared/ui/form-alert/form-alert';
import { CustomerApi, LandGeometry } from '../customer-api';
import {
  DEFAULT_CENTRE,
  LOCALITY_MAX,
  LngLat,
  carryOver,
  isInSriLanka,
  locationErrorMessage,
  locationProblems,
  roundCoordinate,
  savedPoint,
  userSelectedLocation,
} from './land-location';
import { LandMap } from './land-map';
import {
  PlaceSearchFactory,
  PlaceSuggestion,
  SEARCH_DEBOUNCE_MS,
  SEARCH_MIN_CHARS,
} from './place-search';

/** Seam for tests: the browser's geolocation, or null where it does not exist. */
export const GEOLOCATION = new InjectionToken<Geolocation | null>('GEOLOCATION', {
  providedIn: 'root',
  factory: () =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator ? navigator.geolocation : null,
});

/**
 * Where the land is. Search only moves the map; the customer places the pin, names the area and confirms
 * it themselves. The saved location is always `UserSelected` and never verified (develop
 * `LandLocationHttpInput`). Saving writes a new land revision, carrying the survey link and the reported
 * area over unchanged.
 */
@Component({
  selector: 'bm-land-location-section',
  imports: [FormsModule, Button, FormAlert, LandMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-10 border-t border-border pt-8" aria-labelledby="land-location-title">
      <h2 id="land-location-title" class="text-xl text-text">Land location</h2>
      <p class="mt-2 max-w-3xl text-sm text-muted">
        Search finds the area. Place the pin on your land yourself. This location is not verified by
        BuildMind.
      </p>

      @if (current(); as loc) {
        <p class="mt-4 text-sm text-text" data-testid="saved-location">
          Saved: {{ loc.localityName }} · {{ loc.latitude }}, {{ loc.longitude }}
          <span class="text-muted">(you placed this pin · not verified)</span>
        </p>
      } @else {
        <p class="mt-4 text-sm text-muted" data-testid="saved-location">No location saved yet.</p>
      }

      <div class="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          @if (mapToken(); as token) {
            <bm-land-map
              [token]="token"
              [centre]="lookAt()"
              [pin]="pin()"
              (pinChange)="setPin($event)"
            />
          } @else {
            <div
              class="border border-dashed border-border p-5 text-sm text-muted"
              data-testid="map-off"
            >
              The map is not configured for this site. Enter the latitude and longitude of your land
              below, for example from your phone's map app.
            </div>
          }
        </div>

        <div class="space-y-5">
          @if (search.available) {
            <div>
              <label for="land-place-search" class="block text-sm text-text">Find the area</label>
              <input
                id="land-place-search"
                class="mt-1 h-11 w-full border border-border bg-surface px-3 text-text"
                type="search"
                autocomplete="off"
                [ngModel]="query()"
                (ngModelChange)="onQuery($event)"
                placeholder="Village, town or road"
                aria-describedby="land-place-search-hint"
              />
              <p id="land-place-search-hint" class="mt-1 text-xs text-muted">
                Type at least {{ minChars }} letters. Choosing a result only moves the map.
              </p>
              @if (suggestions().length) {
                <ul
                  class="mt-2 divide-y divide-border border border-border"
                  aria-label="Search results"
                >
                  @for (s of suggestions(); track s.id) {
                    <li>
                      <button
                        type="button"
                        class="block w-full px-3 py-2 text-left text-sm hover:bg-surface"
                        (click)="choose(s)"
                      >
                        <span class="text-text">{{ s.name }}</span>
                        @if (s.detail) {
                          <span class="block text-xs text-muted">{{ s.detail }}</span>
                        }
                      </button>
                    </li>
                  }
                </ul>
              }
              @if (searchMessage(); as m) {
                <p class="mt-2 text-sm text-muted" role="status">{{ m }}</p>
              }
            </div>
          }

          <div>
            <button
              bmButton
              type="button"
              variant="secondary"
              [loading]="locating()"
              (click)="useMyLocation()"
            >
              Use my current location
            </button>
            @if (locateMessage(); as m) {
              <p class="mt-2 text-sm text-muted" role="status">{{ m }}</p>
            }
          </div>

          <fieldset class="grid grid-cols-2 gap-3">
            <legend class="mb-1 text-sm text-text">Pin position</legend>
            <label class="text-xs text-muted"
              >Latitude
              <input
                class="mt-1 h-11 w-full border border-border bg-surface px-3 text-text"
                type="number"
                step="any"
                name="lat"
                [ngModel]="latText()"
                (ngModelChange)="setCoordinate('lat', $event)"
            /></label>
            <label class="text-xs text-muted"
              >Longitude
              <input
                class="mt-1 h-11 w-full border border-border bg-surface px-3 text-text"
                type="number"
                step="any"
                name="lng"
                [ngModel]="lngText()"
                (ngModelChange)="setCoordinate('lng', $event)"
            /></label>
          </fieldset>
          @if (outsideSriLanka()) {
            <p class="text-sm text-warning" role="status" data-testid="outside-lk">
              This pin is outside Sri Lanka. Check it before saving.
            </p>
          }

          <div>
            <label for="land-locality" class="block text-sm text-text"
              >Village, town or area name</label
            >
            <input
              id="land-locality"
              class="mt-1 h-11 w-full border border-border bg-surface px-3 text-text"
              type="text"
              [attr.maxlength]="localityMax"
              [ngModel]="locality()"
              (ngModelChange)="locality.set($event); confirmed.set(false)"
            />
          </div>

          <label class="flex items-start gap-2 text-sm text-text">
            <input
              type="checkbox"
              class="mt-1"
              [ngModel]="confirmed()"
              (ngModelChange)="confirmed.set($event)"
            />
            <span
              >I placed this pin on my land myself. I understand BuildMind has not verified
              it.</span
            >
          </label>

          @if (confirmed() && problems().length) {
            <ul class="list-disc pl-5 text-sm text-danger" data-testid="location-problems">
              @for (p of problems(); track p) {
                <li>{{ p }}</li>
              }
            </ul>
          }
          @if (saveError(); as message) {
            <bm-form-alert tone="error" [message]="message" />
            @if (conflict()) {
              <button type="button" class="text-sm" (click)="reload.emit()">
                Reload the latest land
              </button>
            }
          }
          @if (savedNote(); as note) {
            <bm-form-alert tone="success" [message]="note" />
          }

          <button
            bmButton
            type="button"
            [disabled]="!canSave()"
            [loading]="saving()"
            (click)="save()"
          >
            Save land location
          </button>
          <p class="text-xs text-muted">
            Saving creates a new land revision. Confirm the land again before planning.
          </p>
        </div>
      </div>
    </section>
  `,
})
export class LandLocationSection {
  readonly projectId = input.required<string>();
  readonly land = input.required<LandGeometry>();
  readonly saved = output<LandGeometry>();
  readonly reload = output<void>();

  private readonly api = inject(CustomerApi);
  private readonly config = inject(RuntimeConfigService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly geolocation = inject(GEOLOCATION);
  protected readonly search = inject(PlaceSearchFactory).create();
  protected readonly minChars = SEARCH_MIN_CHARS;
  protected readonly localityMax = LOCALITY_MAX;

  protected readonly mapToken = computed(() => {
    const map = this.config.config().map;
    return map.provider === 'mapbox' && map.publicToken.length > 0 ? map.publicToken : null;
  });
  protected readonly current = computed(() => this.land().location ?? null);

  protected readonly pin = signal<LngLat | null>(null);
  protected readonly lookAt = signal<LngLat | null>(null);
  protected readonly latText = signal<string>('');
  protected readonly lngText = signal<string>('');
  protected readonly locality = signal('');
  protected readonly confirmed = signal(false);
  protected readonly query = signal('');
  protected readonly suggestions = signal<readonly PlaceSuggestion[]>([]);
  protected readonly searchMessage = signal<string | null>(null);
  protected readonly locating = signal(false);
  protected readonly locateMessage = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);
  protected readonly conflict = signal(false);
  protected readonly savedNote = signal<string | null>(null);

  protected readonly problems = computed(() => locationProblems(this.locality(), this.pin()));
  protected readonly canSave = computed(
    () => this.confirmed() && this.problems().length === 0 && !this.saving(),
  );
  protected readonly outsideSriLanka = computed(() => {
    const p = this.pin();
    return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && !isInSriLanka(p);
  });

  private timer: ReturnType<typeof setTimeout> | null = null;
  private searchSerial = 0;

  constructor() {
    // Start from the saved location of whichever land revision is shown.
    effect(() => {
      const land = this.land();
      untracked(() => {
        const point = savedPoint(land);
        this.locality.set(land.location?.localityName ?? '');
        this.showPin(point);
        this.lookAt.set(point);
        this.confirmed.set(false);
      });
    });
    this.destroyRef.onDestroy(() => {
      if (this.timer) clearTimeout(this.timer);
      this.search.endSession();
    });
  }

  protected setPin(point: LngLat): void {
    this.showPin(point);
    this.confirmed.set(false);
    this.savedNote.set(null);
  }

  protected setCoordinate(axis: 'lat' | 'lng', value: unknown): void {
    const text = value === null || value === undefined ? '' : String(value);
    (axis === 'lat' ? this.latText : this.lngText).set(text);
    const lat = Number(this.latText());
    const lng = Number(this.lngText());
    const complete = this.latText() !== '' && this.lngText() !== '';
    this.pin.set(complete && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);
    this.confirmed.set(false);
    this.savedNote.set(null);
  }

  protected onQuery(value: string): void {
    this.query.set(value ?? '');
    this.searchMessage.set(null);
    if (this.timer) clearTimeout(this.timer);
    const q = this.query().trim();
    if (q.length < SEARCH_MIN_CHARS) {
      this.suggestions.set([]);
      return;
    }
    this.timer = setTimeout(() => void this.runSuggest(q), SEARCH_DEBOUNCE_MS);
  }

  private async runSuggest(q: string): Promise<void> {
    const serial = ++this.searchSerial;
    try {
      const results = await this.search.suggest(q, this.pin() ?? this.lookAt() ?? DEFAULT_CENTRE);
      if (serial !== this.searchSerial) return;
      this.suggestions.set(results);
      if (!results.length) this.searchMessage.set('No places found. Try a nearby town.');
    } catch {
      if (serial === this.searchSerial)
        this.searchMessage.set(
          'Search is not available right now. Move the map or type the coordinates.',
        );
    }
  }

  /** A chosen result moves the map and suggests the area name. It never places or saves the pin. */
  protected async choose(s: PlaceSuggestion): Promise<void> {
    this.suggestions.set([]);
    try {
      const place = await this.search.retrieve(s.id);
      if (!place) {
        this.searchMessage.set('That place could not be opened. Try another result.');
        return;
      }
      this.lookAt.set(place.point);
      if (!this.locality().trim()) this.locality.set(place.name.slice(0, LOCALITY_MAX));
      this.searchMessage.set(`Map moved to ${place.name}. Now place the pin on your land.`);
    } catch {
      this.searchMessage.set('That place could not be opened. Try another result.');
    }
  }

  protected useMyLocation(): void {
    const geo = this.geolocation;
    if (!geo) {
      this.locateMessage.set('This browser cannot share your location. Use search or the map.');
      return;
    }
    this.locating.set(true);
    this.locateMessage.set(null);
    geo.getCurrentPosition(
      (pos) => {
        const point = {
          lat: roundCoordinate(pos.coords.latitude),
          lng: roundCoordinate(pos.coords.longitude),
        };
        this.lookAt.set(point);
        this.setPin(point);
        this.locating.set(false);
        this.locateMessage.set(
          `Pin placed at your current location (accurate to about ${Math.round(pos.coords.accuracy)} m). Move it if you are not on the land.`,
        );
      },
      (err) => {
        this.locating.set(false);
        this.locateMessage.set(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission was not given. Use search or the map instead.'
            : 'Your location could not be found. Use search or the map instead.',
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  protected save(): void {
    const point = this.pin();
    if (!this.canSave() || !point) return;
    const land = this.land();
    this.saving.set(true);
    this.saveError.set(null);
    this.conflict.set(false);
    this.savedNote.set(null);
    this.api
      .replaceLand(this.projectId(), land.exterior, land.landRevisionId, {
        ...carryOver(land),
        location: userSelectedLocation(this.locality(), point),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (value) => {
          this.saving.set(false);
          this.search.endSession();
          this.saved.emit(value);
          this.savedNote.set('Location saved. Confirm the land again before planning.');
        },
        error: (e: AppError) => {
          this.saving.set(false);
          const stale = e.kind === 'conflict';
          this.conflict.set(stale);
          this.saveError.set(
            stale
              ? 'This land changed since you opened it. Reload it, then place the pin again.'
              : locationErrorMessage(e.code, e.message),
          );
        },
      });
  }

  private showPin(point: LngLat | null): void {
    this.pin.set(point);
    this.latText.set(point ? String(point.lat) : '');
    this.lngText.set(point ? String(point.lng) : '');
  }
}
