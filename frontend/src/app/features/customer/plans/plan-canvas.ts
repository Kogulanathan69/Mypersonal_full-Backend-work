import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  Corner,
  DragSession,
  Ghost,
  beginMoveRoom,
  beginOpening,
  beginResize,
  beginWallEnd,
  cornerPoint,
  finishDrag,
  ghostOf,
  nudgeIntent,
  updateDrag,
} from './plan-drag';
import {
  PlanFloor,
  PlanOpening,
  PlanRoom,
  PlanWall,
  Point,
  boundsHeight,
  boundsWidth,
  floorBounds,
  isRectangle,
  pointOnWall,
  roomBounds,
  wallLength,
} from '../../../shared/plan/plan-geometry';
import { NeighborPolicy, PlanIntent } from './plan-intents';

export type PlanSelection =
  | { readonly kind: 'room'; readonly id: string }
  | { readonly kind: 'wall'; readonly id: string }
  | { readonly kind: 'opening'; readonly id: string };

const MARGIN_M = 1.5;
const CORNERS: readonly Corner[] = ['sw', 'se', 'ne', 'nw'];

/**
 * Draws one floor and turns pointer and keyboard interaction into plan edit intents.
 *
 * It never changes the plan it draws. A drag shows a dashed outline while the pointer is down; when it
 * is released the canvas emits an intent, and the page asks the server to preview it as a candidate.
 * Plan up is positive y, so everything is drawn inside a vertically flipped group.
 */
@Component({
  selector: 'bm-plan-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="overflow-auto border border-border bg-paper p-4">
      <svg
        #svg
        class="block min-h-[22rem] touch-none select-none"
        [class.cursor-crosshair]="editable() && drag()"
        [style.width.%]="zoom()"
        [attr.viewBox]="viewBox()"
        role="group"
        [attr.aria-label]="label()"
        (pointermove)="onMove($event)"
        (pointerup)="onUp($event)"
        (pointercancel)="cancelDrag()"
        (keydown.escape)="cancelDrag()"
      >
        <g transform="scale(1,-1)">
          @for (room of floor()?.rooms ?? []; track room.id) {
            <polygon
              [attr.points]="points(room.polygon)"
              class="outline-none focus-visible:[stroke:var(--color-ink)]"
              [class.cursor-move]="editable()"
              [attr.fill]="roomFill(room)"
              stroke="var(--color-accent-strong)"
              [attr.stroke-width]="isSelected('room', room.id) ? 0.14 : 0.06"
              tabindex="0"
              role="button"
              [attr.aria-pressed]="isSelected('room', room.id)"
              [attr.aria-label]="roomLabel(room)"
              (pointerdown)="onRoomDown($event, room)"
              (keydown)="onRoomKey($event, room)"
            />
          }
          @for (wall of floor()?.walls ?? []; track wall.id) {
            <line
              [attr.x1]="wall.start.x"
              [attr.y1]="wall.start.y"
              [attr.x2]="wall.end.x"
              [attr.y2]="wall.end.y"
              stroke="var(--color-ink)"
              [attr.stroke-width]="Math.max(0.12, wall.thickness)"
              stroke-linecap="square"
              class="pointer-events-none"
            />
            <line
              [attr.x1]="wall.start.x"
              [attr.y1]="wall.start.y"
              [attr.x2]="wall.end.x"
              [attr.y2]="wall.end.y"
              stroke="var(--color-transparent)"
              stroke-width="0.5"
              class="cursor-pointer outline-none"
              tabindex="0"
              role="button"
              [attr.aria-pressed]="isSelected('wall', wall.id)"
              [attr.aria-label]="wallLabel(wall)"
              (pointerdown)="onWallDown($event, wall)"
              (keydown)="onSelectKey($event, 'wall', wall.id)"
            />
            @if (isSelected('wall', wall.id)) {
              <line
                [attr.x1]="wall.start.x"
                [attr.y1]="wall.start.y"
                [attr.x2]="wall.end.x"
                [attr.y2]="wall.end.y"
                stroke="var(--color-accent-strong)"
                stroke-width="0.12"
                class="pointer-events-none"
              />
            }
          }
          @for (opening of floor()?.openings ?? []; track opening.id) {
            @if (openingSegment(opening); as seg) {
              <line
                [attr.x1]="seg.from.x"
                [attr.y1]="seg.from.y"
                [attr.x2]="seg.to.x"
                [attr.y2]="seg.to.y"
                stroke="var(--color-paper)"
                stroke-width="0.34"
                class="pointer-events-none"
              />
              <line
                [attr.x1]="seg.from.x"
                [attr.y1]="seg.from.y"
                [attr.x2]="seg.to.x"
                [attr.y2]="seg.to.y"
                stroke="var(--color-accent-strong)"
                [attr.stroke-width]="isSelected('opening', opening.id) ? 0.3 : 0.2"
                [attr.stroke-dasharray]="opening.type === 'window' ? '0.25 0.15' : null"
                class="cursor-pointer outline-none focus-visible:[stroke:var(--color-ink)]"
                tabindex="0"
                role="button"
                [attr.aria-pressed]="isSelected('opening', opening.id)"
                [attr.aria-label]="openingLabel(opening)"
                (pointerdown)="onOpeningDown($event, opening)"
                (keydown)="onSelectKey($event, 'opening', opening.id)"
              />
            }
          }
          @if (editable()) {
            @if (selectedRoom(); as room) {
              @if (rectangle(room)) {
                @for (corner of corners; track corner) {
                  <circle
                    [attr.cx]="cornerAt(room, corner).x"
                    [attr.cy]="cornerAt(room, corner).y"
                    r="0.24"
                    fill="var(--color-paper)"
                    stroke="var(--color-ink)"
                    stroke-width="0.07"
                    class="cursor-nwse-resize"
                    data-handle="resize"
                    (pointerdown)="onCornerDown($event, room, corner)"
                  />
                }
              }
            }
            @if (selectedWall(); as wall) {
              @for (end of ends; track end) {
                <circle
                  [attr.cx]="wall[end].x"
                  [attr.cy]="wall[end].y"
                  r="0.24"
                  fill="var(--color-paper)"
                  stroke="var(--color-ink)"
                  stroke-width="0.07"
                  class="cursor-move"
                  data-handle="wall-end"
                  (pointerdown)="onWallEndDown($event, wall, end)"
                />
              }
            }
          }
          @if (ghost(); as g) {
            @switch (g.kind) {
              @case ('polygon') {
                <polygon
                  [attr.points]="points(g.points)"
                  fill="none"
                  stroke="var(--color-ink)"
                  stroke-width="0.1"
                  stroke-dasharray="0.3 0.2"
                  class="pointer-events-none"
                  data-ghost
                />
              }
              @default {
                <line
                  [attr.x1]="g.from.x"
                  [attr.y1]="g.from.y"
                  [attr.x2]="g.to.x"
                  [attr.y2]="g.to.y"
                  stroke="var(--color-ink)"
                  stroke-width="0.14"
                  stroke-dasharray="0.3 0.2"
                  class="pointer-events-none"
                  data-ghost
                />
              }
            }
          }
        </g>
        @for (room of floor()?.rooms ?? []; track room.id) {
          <text
            class="pointer-events-none"
            [attr.x]="centre(room).x"
            [attr.y]="-centre(room).y"
            text-anchor="middle"
            dominant-baseline="middle"
            font-size="0.6"
            fill="var(--color-ink)"
          >
            {{ room.name }}
          </text>
        }
      </svg>
    </div>
  `,
})
export class PlanCanvas {
  readonly floor = input<PlanFloor | undefined>(undefined);
  readonly label = input('Floor plan');
  readonly selection = input<PlanSelection | null>(null);
  /** When false the drawing is a read-only picture (the candidate, or while a preview is open). */
  readonly editable = input(false);
  readonly neighborPolicy = input<NeighborPolicy>('reject');
  readonly zoom = input(100);

  readonly selectionChange = output<PlanSelection | null>();
  /** What the person asked for. Never applied by the canvas. */
  readonly intent = output<PlanIntent>();

  protected readonly Math = Math;
  protected readonly corners = CORNERS;
  protected readonly ends = ['start', 'end'] as const;
  private readonly svg = viewChild.required<ElementRef<SVGSVGElement>>('svg');
  protected readonly drag = signal<DragSession | null>(null);

  protected readonly view = computed(() => {
    const b = floorBounds(this.floor());
    const w = boundsWidth(b) + MARGIN_M * 2;
    const h = boundsHeight(b) + MARGIN_M * 2;
    return { x: b.minX - MARGIN_M, y: -(b.maxY + MARGIN_M), w, h };
  });
  protected readonly viewBox = computed(() => {
    const v = this.view();
    return `${v.x} ${v.y} ${v.w} ${v.h}`;
  });
  protected readonly ghost = computed<Ghost | null>(() => {
    const d = this.drag();
    return d ? ghostOf(d) : null;
  });
  protected readonly selectedRoom = computed(() => {
    const s = this.selection();
    return s?.kind === 'room' ? this.floor()?.rooms.find((r) => r.id === s.id) : undefined;
  });
  protected readonly selectedWall = computed(() => {
    const s = this.selection();
    return s?.kind === 'wall' ? this.floor()?.walls.find((w) => w.id === s.id) : undefined;
  });

  protected isSelected(kind: PlanSelection['kind'], id: string): boolean {
    const s = this.selection();
    return s?.kind === kind && s.id === id;
  }
  protected points(points: readonly Point[]): string {
    return points.map((p) => `${p.x},${p.y}`).join(' ');
  }
  protected centre(room: PlanRoom): Point {
    const b = roomBounds(room);
    return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
  }
  protected roomFill(room: PlanRoom): string {
    const share = this.isSelected('room', room.id) ? 26 : 13;
    return `color-mix(in srgb, var(--color-accent) ${share}%, transparent)`;
  }
  protected rectangle(room: PlanRoom): boolean {
    return isRectangle(room);
  }
  protected cornerAt(room: PlanRoom, corner: Corner): Point {
    return cornerPoint(room, corner);
  }
  protected roomLabel(room: PlanRoom): string {
    const b = roomBounds(room);
    return `Room ${room.name}, ${boundsWidth(b)} by ${boundsHeight(b)} metres`;
  }
  protected wallLabel(wall: PlanWall): string {
    return `Wall, ${wallLength(wall)} metres long`;
  }
  protected openingLabel(opening: PlanOpening): string {
    const rooms = (this.floor()?.rooms ?? [])
      .filter((r) => r.wallIds.includes(opening.wallId))
      .map((r) => r.name);
    const where = rooms.length ? `, in ${rooms.join(' and ')}` : '';
    return `${opening.type === 'window' ? 'Window' : 'Door'}, ${opening.width} metres wide${where}`;
  }
  protected openingSegment(opening: PlanOpening): { from: Point; to: Point } | null {
    const wall = this.floor()?.walls.find((w) => w.id === opening.wallId);
    if (!wall) return null;
    return {
      from: pointOnWall(wall, opening.offset),
      to: pointOnWall(wall, opening.offset + opening.width),
    };
  }

  /** Client pixels to plan metres, using the viewBox directly (no browser matrix needed). */
  private toPlan(e: MouseEvent): Point {
    const rect = this.svg().nativeElement.getBoundingClientRect();
    const v = this.view();
    const scale = Math.min(rect.width / v.w, rect.height / v.h) || 1;
    const offX = (rect.width - v.w * scale) / 2;
    const offY = (rect.height - v.h * scale) / 2;
    return {
      x: v.x + (e.clientX - rect.left - offX) / scale,
      y: -(v.y + (e.clientY - rect.top - offY) / scale),
    };
  }

  private start(e: PointerEvent, session: DragSession): void {
    e.preventDefault();
    e.stopPropagation();
    this.svg().nativeElement.setPointerCapture?.(e.pointerId);
    this.drag.set(session);
  }

  protected onRoomDown(e: PointerEvent, room: PlanRoom): void {
    this.selectionChange.emit({ kind: 'room', id: room.id });
    if (this.editable()) this.start(e, beginMoveRoom(room, this.toPlan(e)));
  }
  protected onCornerDown(e: PointerEvent, room: PlanRoom, corner: Corner): void {
    if (this.editable()) this.start(e, beginResize(room, corner));
  }
  protected onWallDown(e: PointerEvent, wall: PlanWall): void {
    e.preventDefault();
    this.selectionChange.emit({ kind: 'wall', id: wall.id });
  }
  protected onWallEndDown(e: PointerEvent, wall: PlanWall, end: 'start' | 'end'): void {
    if (this.editable()) this.start(e, beginWallEnd(wall, end));
  }
  protected onOpeningDown(e: PointerEvent, opening: PlanOpening): void {
    this.selectionChange.emit({ kind: 'opening', id: opening.id });
    const wall = this.floor()?.walls.find((w) => w.id === opening.wallId);
    if (this.editable() && wall) this.start(e, beginOpening(wall, opening, this.toPlan(e)));
  }

  protected onMove(e: PointerEvent): void {
    const d = this.drag();
    if (d) this.drag.set(updateDrag(d, this.toPlan(e)));
  }
  protected onUp(e: PointerEvent): void {
    const d = this.drag();
    if (!d) return;
    const finished = updateDrag(d, this.toPlan(e));
    this.drag.set(null);
    this.svg().nativeElement.releasePointerCapture?.(e.pointerId);
    const intent = finishDrag(finished, this.neighborPolicy());
    if (intent) this.intent.emit(intent);
  }
  protected cancelDrag(): void {
    this.drag.set(null);
  }

  protected onRoomKey(e: KeyboardEvent, room: PlanRoom): void {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.selectionChange.emit({ kind: 'room', id: room.id });
      return;
    }
    if (!this.editable()) return;
    const intent = nudgeIntent(room.id, e.key, e.shiftKey, this.neighborPolicy());
    if (intent) {
      e.preventDefault();
      this.selectionChange.emit({ kind: 'room', id: room.id });
      this.intent.emit(intent);
    }
  }
  protected onSelectKey(e: KeyboardEvent, kind: PlanSelection['kind'], id: string): void {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      this.selectionChange.emit({ kind, id });
    }
  }
}
