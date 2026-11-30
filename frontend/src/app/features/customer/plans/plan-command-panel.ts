import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from '../../../shared/ui/button/button';
import { PlanSelection } from './plan-canvas';
import {
  PlanFloor,
  findOpening,
  findRoom,
  findWall,
  floorBounds,
  roomBounds,
  wallLength,
} from '../../../shared/plan/plan-geometry';
import { NeighborPolicy, PlanIntent } from './plan-intents';

interface Form {
  moveX: number;
  moveY: number;
  widthPct: number;
  depthPct: number;
  removeOrphans: boolean;
  thickness: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  openingOffset: number;
  newOpeningType: 'door' | 'window';
  newOpeningOffset: number;
  newOpeningWidth: number;
  roomName: string;
  roomType: string;
  roomX: number;
  roomY: number;
  roomWidth: number;
  roomDepth: number;
  roomWall: number;
  roomDoor: boolean;
}

const INPUT =
  'mt-1 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-text tabular-nums';
const LABEL = 'block text-sm text-muted';

/**
 * Typed forms for every plan edit the backend supports. Each form only builds a `PlanIntent`; the
 * page turns it into a command, asks the server for a preview, and nothing is applied until the
 * person says so. The forms are also the keyboard route to everything the canvas can do by pointer.
 */
@Component({
  selector: 'bm-plan-command-panel',
  imports: [FormsModule, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      @if (disabled()) {
        <p class="text-sm text-muted" role="status">
          Apply or reject the preview below before making another change.
        </p>
      }
      <div>
        <label [class]="label" for="neighbor-policy">If a neighbouring room is in the way</label>
        <select
          id="neighbor-policy"
          [class]="input"
          [ngModel]="neighborPolicy()"
          (ngModelChange)="neighborPolicy.set($event)"
          [disabled]="disabled()"
        >
          <option value="reject">Do not change it (reject the edit)</option>
          <option value="adjustAdjacent">Adjust the neighbour to fit</option>
        </select>
      </div>

      @if (room(); as r) {
        <fieldset class="space-y-3 border-t border-border pt-5" [disabled]="disabled()">
          <legend class="font-medium text-text">Room: {{ r.name }}</legend>
          <div class="grid grid-cols-2 gap-3">
            <label [class]="label"
              >Move across (m)<input
                type="number"
                step="0.05"
                [class]="input"
                [ngModel]="form().moveX"
                (ngModelChange)="set('moveX', $event)"
            /></label>
            <label [class]="label"
              >Move up (m)<input
                type="number"
                step="0.05"
                [class]="input"
                [ngModel]="form().moveY"
                (ngModelChange)="set('moveY', $event)"
            /></label>
          </div>
          <button
            bmButton
            size="sm"
            variant="secondary"
            type="button"
            [disabled]="!moveOk()"
            (click)="move(r.id)"
          >
            Preview move
          </button>
          <div class="grid grid-cols-2 gap-3 pt-2">
            <label [class]="label"
              >Width (%)<input
                type="number"
                min="10"
                step="5"
                [class]="input"
                [ngModel]="form().widthPct"
                (ngModelChange)="set('widthPct', $event)"
            /></label>
            <label [class]="label"
              >Depth (%)<input
                type="number"
                min="10"
                step="5"
                [class]="input"
                [ngModel]="form().depthPct"
                (ngModelChange)="set('depthPct', $event)"
            /></label>
          </div>
          <p class="text-xs text-muted">The bottom-left corner stays where it is.</p>
          <button
            bmButton
            size="sm"
            variant="secondary"
            type="button"
            [disabled]="!resizeOk()"
            (click)="resize(r.id)"
          >
            Preview resize
          </button>
          <div class="pt-2">
            <label class="flex items-start gap-3 text-sm text-muted"
              ><input
                class="mt-1"
                type="checkbox"
                [ngModel]="form().removeOrphans"
                (ngModelChange)="set('removeOrphans', $event)"
              /><span>Also remove its doors and windows</span></label
            >
            <button
              class="mt-3"
              bmButton
              size="sm"
              variant="danger"
              type="button"
              (click)="remove(r.id)"
            >
              Preview removing this room
            </button>
          </div>
        </fieldset>
      }

      @if (wall(); as w) {
        <fieldset class="space-y-3 border-t border-border pt-5" [disabled]="disabled()">
          <legend class="font-medium text-text">Wall, {{ length(w.id) }} m long</legend>
          <label [class]="label"
            >Thickness (m)<input
              type="number"
              step="0.01"
              min="0.01"
              [class]="input"
              [ngModel]="form().thickness"
              (ngModelChange)="set('thickness', $event)"
          /></label>
          <div class="grid grid-cols-2 gap-3">
            <label [class]="label"
              >Start across<input
                type="number"
                step="0.05"
                [class]="input"
                [ngModel]="form().startX"
                (ngModelChange)="set('startX', $event)"
            /></label>
            <label [class]="label"
              >Start up<input
                type="number"
                step="0.05"
                [class]="input"
                [ngModel]="form().startY"
                (ngModelChange)="set('startY', $event)"
            /></label>
            <label [class]="label"
              >End across<input
                type="number"
                step="0.05"
                [class]="input"
                [ngModel]="form().endX"
                (ngModelChange)="set('endX', $event)"
            /></label>
            <label [class]="label"
              >End up<input
                type="number"
                step="0.05"
                [class]="input"
                [ngModel]="form().endY"
                (ngModelChange)="set('endY', $event)"
            /></label>
          </div>
          <button
            bmButton
            size="sm"
            variant="secondary"
            type="button"
            [disabled]="!wallOk()"
            (click)="updateWall(w.id)"
          >
            Preview wall change
          </button>
          <div class="grid grid-cols-3 gap-3 pt-2">
            <label [class]="label"
              >Add
              <select
                [class]="input"
                [ngModel]="form().newOpeningType"
                (ngModelChange)="set('newOpeningType', $event)"
              >
                <option value="door">Door</option>
                <option value="window">Window</option>
              </select></label
            >
            <label [class]="label"
              >Along (m)<input
                type="number"
                step="0.05"
                min="0"
                [class]="input"
                [ngModel]="form().newOpeningOffset"
                (ngModelChange)="set('newOpeningOffset', $event)"
            /></label>
            <label [class]="label"
              >Width (m)<input
                type="number"
                step="0.05"
                min="0.1"
                [class]="input"
                [ngModel]="form().newOpeningWidth"
                (ngModelChange)="set('newOpeningWidth', $event)"
            /></label>
          </div>
          <button
            bmButton
            size="sm"
            variant="secondary"
            type="button"
            [disabled]="!addOpeningOk()"
            (click)="addOpening(w.id)"
          >
            Preview adding it
          </button>
        </fieldset>
      }

      @if (opening(); as o) {
        <fieldset class="space-y-3 border-t border-border pt-5" [disabled]="disabled()">
          <legend class="font-medium text-text">
            {{ o.type === 'window' ? 'Window' : 'Door' }}, {{ o.width }} m wide
          </legend>
          <label [class]="label"
            >Distance along its wall (m)<input
              type="number"
              step="0.05"
              min="0"
              [class]="input"
              [ngModel]="form().openingOffset"
              (ngModelChange)="set('openingOffset', $event)"
          /></label>
          <div class="flex flex-wrap gap-3">
            <button
              bmButton
              size="sm"
              variant="secondary"
              type="button"
              [disabled]="!openingOk()"
              (click)="moveOpening(o.id)"
            >
              Preview move
            </button>
            <button bmButton size="sm" variant="danger" type="button" (click)="removeOpening(o.id)">
              Preview removing it
            </button>
          </div>
        </fieldset>
      }

      <fieldset class="space-y-3 border-t border-border pt-5" [disabled]="disabled()">
        <legend class="font-medium text-text">Add a room</legend>
        <div class="grid grid-cols-2 gap-3">
          <label [class]="label"
            >Name<input
              type="text"
              maxlength="200"
              [class]="input"
              [ngModel]="form().roomName"
              (ngModelChange)="set('roomName', $event)"
          /></label>
          <label [class]="label"
            >Type<input
              type="text"
              maxlength="100"
              [class]="input"
              [ngModel]="form().roomType"
              (ngModelChange)="set('roomType', $event)"
          /></label>
          <label [class]="label"
            >Left edge (m)<input
              type="number"
              step="0.05"
              [class]="input"
              [ngModel]="form().roomX"
              (ngModelChange)="set('roomX', $event)"
          /></label>
          <label [class]="label"
            >Bottom edge (m)<input
              type="number"
              step="0.05"
              [class]="input"
              [ngModel]="form().roomY"
              (ngModelChange)="set('roomY', $event)"
          /></label>
          <label [class]="label"
            >Width (m)<input
              type="number"
              step="0.05"
              min="0.5"
              [class]="input"
              [ngModel]="form().roomWidth"
              (ngModelChange)="set('roomWidth', $event)"
          /></label>
          <label [class]="label"
            >Depth (m)<input
              type="number"
              step="0.05"
              min="0.5"
              [class]="input"
              [ngModel]="form().roomDepth"
              (ngModelChange)="set('roomDepth', $event)"
          /></label>
        </div>
        <label [class]="label"
          >Wall thickness (m)<input
            type="number"
            step="0.01"
            min="0.01"
            [class]="input"
            [ngModel]="form().roomWall"
            (ngModelChange)="set('roomWall', $event)"
        /></label>
        <label class="flex items-start gap-3 text-sm text-muted"
          ><input
            class="mt-1"
            type="checkbox"
            [ngModel]="form().roomDoor"
            (ngModelChange)="set('roomDoor', $event)"
          /><span>Include a door in its bottom wall</span></label
        >
        <button
          bmButton
          size="sm"
          variant="secondary"
          type="button"
          [disabled]="!roomOk()"
          (click)="addRoom()"
        >
          Preview adding this room
        </button>
      </fieldset>
    </div>
  `,
})
export class PlanCommandPanel {
  readonly floor = input<PlanFloor | undefined>(undefined);
  readonly selection = input<PlanSelection | null>(null);
  readonly disabled = input(false);
  readonly neighborPolicy = model<NeighborPolicy>('reject');
  readonly intent = output<PlanIntent>();

  protected readonly label = LABEL;
  protected readonly input = INPUT;

  protected readonly form = signal<Form>({
    moveX: 0,
    moveY: 0,
    widthPct: 100,
    depthPct: 100,
    removeOrphans: true,
    thickness: 0.2,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    openingOffset: 0,
    newOpeningType: 'door',
    newOpeningOffset: 0.5,
    newOpeningWidth: 0.9,
    roomName: 'New room',
    roomType: 'bedroom',
    roomX: 0,
    roomY: 0,
    roomWidth: 3,
    roomDepth: 3,
    roomWall: 0.2,
    roomDoor: true,
  });

  protected readonly room = computed(() => {
    const s = this.selection();
    return s?.kind === 'room' ? findRoom(this.floor(), s.id) : undefined;
  });
  protected readonly wall = computed(() => {
    const s = this.selection();
    return s?.kind === 'wall' ? findWall(this.floor(), s.id) : undefined;
  });
  protected readonly opening = computed(() => {
    const s = this.selection();
    return s?.kind === 'opening' ? findOpening(this.floor(), s.id) : undefined;
  });

  constructor() {
    // Selecting something resets its fields to the current values, so an untouched field never
    // becomes part of a command.
    effect(() => {
      const wall = this.wall();
      const opening = this.opening();
      this.form.update((f) => ({
        ...f,
        moveX: 0,
        moveY: 0,
        widthPct: 100,
        depthPct: 100,
        ...(wall
          ? {
              thickness: wall.thickness,
              startX: wall.start.x,
              startY: wall.start.y,
              endX: wall.end.x,
              endY: wall.end.y,
              newOpeningOffset: Math.min(0.5, wallLength(wall) / 2),
            }
          : {}),
        ...(opening ? { openingOffset: opening.offset } : {}),
      }));
    });
    effect(() => {
      // Offer the next free spot to the right of everything already drawn.
      const b = floorBounds(this.floor());
      this.form.update((f) => ({
        ...f,
        roomX: Math.round((b.maxX + 0.5) * 20) / 20,
        roomY: b.minY,
      }));
    });
  }

  protected set<K extends keyof Form>(key: K, value: Form[K] | null): void {
    this.form.update((f) => ({
      ...f,
      [key]: value ?? (typeof f[key] === 'number' ? Number.NaN : f[key]),
    }));
  }

  protected length(wallId: string): number {
    const w = findWall(this.floor(), wallId);
    return w ? wallLength(w) : 0;
  }

  private readonly finite = (...v: number[]) => v.every((n) => Number.isFinite(n));

  protected readonly moveOk = computed(() => {
    const f = this.form();
    return this.finite(f.moveX, f.moveY) && (f.moveX !== 0 || f.moveY !== 0);
  });
  protected readonly resizeOk = computed(() => {
    const f = this.form();
    return (
      this.finite(f.widthPct, f.depthPct) &&
      f.widthPct > 0 &&
      f.depthPct > 0 &&
      (f.widthPct !== 100 || f.depthPct !== 100)
    );
  });
  protected readonly wallOk = computed(() => {
    const f = this.form();
    const w = this.wall();
    if (!w || !this.finite(f.thickness, f.startX, f.startY, f.endX, f.endY) || f.thickness <= 0)
      return false;
    const changed =
      f.thickness !== w.thickness ||
      f.startX !== w.start.x ||
      f.startY !== w.start.y ||
      f.endX !== w.end.x ||
      f.endY !== w.end.y;
    return changed && (f.startX !== f.endX || f.startY !== f.endY);
  });
  protected readonly addOpeningOk = computed(() => {
    const f = this.form();
    return (
      this.finite(f.newOpeningOffset, f.newOpeningWidth) &&
      f.newOpeningOffset >= 0 &&
      f.newOpeningWidth > 0
    );
  });
  protected readonly openingOk = computed(() => {
    const f = this.form();
    const o = this.opening();
    return (
      !!o && this.finite(f.openingOffset) && f.openingOffset >= 0 && f.openingOffset !== o.offset
    );
  });
  protected readonly roomOk = computed(() => {
    const f = this.form();
    return (
      f.roomName.trim().length > 0 &&
      f.roomType.trim().length > 0 &&
      this.finite(f.roomX, f.roomY, f.roomWidth, f.roomDepth, f.roomWall) &&
      f.roomWidth > 0 &&
      f.roomDepth > 0 &&
      f.roomWall > 0
    );
  });

  protected move(roomId: string): void {
    const f = this.form();
    this.intent.emit({
      type: 'moveRoom',
      roomId,
      deltaX: f.moveX,
      deltaY: f.moveY,
      neighborPolicy: this.neighborPolicy(),
    });
  }
  protected resize(roomId: string): void {
    const f = this.form();
    const room = this.room();
    if (!room) return;
    const b = roomBounds(room);
    this.intent.emit({
      type: 'resizeRoom',
      roomId,
      scaleX: f.widthPct / 100,
      scaleY: f.depthPct / 100,
      anchorX: b.minX,
      anchorY: b.minY,
      neighborPolicy: this.neighborPolicy(),
    });
  }
  protected remove(roomId: string): void {
    this.intent.emit({
      type: 'removeRoom',
      roomId,
      removeOrphanOpenings: this.form().removeOrphans,
    });
  }
  protected updateWall(wallId: string): void {
    const f = this.form();
    const w = this.wall();
    if (!w) return;
    this.intent.emit({
      type: 'updateWall',
      wallId,
      ...(f.thickness !== w.thickness ? { thickness: f.thickness } : {}),
      ...(f.startX !== w.start.x ? { startX: f.startX } : {}),
      ...(f.startY !== w.start.y ? { startY: f.startY } : {}),
      ...(f.endX !== w.end.x ? { endX: f.endX } : {}),
      ...(f.endY !== w.end.y ? { endY: f.endY } : {}),
    });
  }
  protected addOpening(wallId: string): void {
    const f = this.form();
    this.intent.emit({
      type: 'addOpening',
      wallId,
      openingType: f.newOpeningType,
      offset: f.newOpeningOffset,
      width: f.newOpeningWidth,
    });
  }
  protected moveOpening(openingId: string): void {
    this.intent.emit({ type: 'moveOpening', openingId, offset: this.form().openingOffset });
  }
  protected removeOpening(openingId: string): void {
    this.intent.emit({ type: 'removeOpening', openingId });
  }
  protected addRoom(): void {
    const f = this.form();
    this.intent.emit({
      type: 'addRoom',
      name: f.roomName.trim(),
      roomType: f.roomType.trim(),
      x: f.roomX,
      y: f.roomY,
      width: f.roomWidth,
      height: f.roomDepth,
      wallThickness: f.roomWall,
      ...(f.roomDoor
        ? {
            door: { offset: Math.min(0.5, f.roomWidth / 4), width: Math.min(0.9, f.roomWidth / 2) },
          }
        : {}),
    });
  }
}
