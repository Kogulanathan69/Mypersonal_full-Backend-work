import { PlanFloor } from '../../shared/plan/plan-geometry';
import { SAMPLE, sampleFloor, uid } from '../../shared/plan/plan-sample';
import { replaceMockPlan } from './mock-customer-plan';
import {
  MockHandler,
  MockReply,
  ok,
  problem,
  registerMockHandlers,
  registerMockReset,
} from './mock-backend';

/**
 * Demo land, requirements, generation, comparison and manual plan creation for the mock build only.
 * The replies follow the develop contracts; the numbers are demo values, never real planning output.
 */

const PROJECT = SAMPLE.projectId;
const COORDINATES = {
  type: 'localCartesian',
  unit: 'm',
  origin: { x: 0, y: 0 },
  xDirection: 'right',
  yDirection: 'up',
};
const CATALOGUE_VERSION = 'demo-catalogue-1';
const LAND_BOX = { width: 20, depth: 15 };

const LAND = {
  landRevisionId: SAMPLE.landRevisionId,
  projectId: PROJECT,
  revisionNumber: 1,
  exterior: [
    { x: 0, y: 0 },
    { x: LAND_BOX.width, y: 0 },
    { x: LAND_BOX.width, y: LAND_BOX.depth },
    { x: 0, y: LAND_BOX.depth },
  ],
  coordinateSystem: COORDINATES,
  areaM2: LAND_BOX.width * LAND_BOX.depth,
  edgeCount: 4,
  surveyId: null,
  createdAtUtc: '2026-11-25T08:00:00Z',
  geometryDigest: 'demo-land-digest',
  provenance: 'DEMO',
};

const CATALOGUE = {
  version: CATALOGUE_VERSION,
  schemaVersion: '1',
  floorCountBounds: { minimum: 1, maximum: 1 },
  rooms: [
    { roomType: 'living', bounds: { minimum: 1, maximum: 2 }, required: true },
    { roomType: 'kitchen', bounds: { minimum: 1, maximum: 1 }, required: true },
    { roomType: 'bedroom', bounds: { minimum: 1, maximum: 4 }, required: true },
  ],
  additionalSpaces: [],
  relationships: [],
  designMethods: ['AI_GENERATED', 'MANUAL'],
  designMethodPolicyAvailable: true,
  designMethodRequired: true,
};

interface Requirements {
  revisionId: string;
  projectId: string;
  revisionNumber: number;
  schemaVersion: string;
  catalogueVersion: string;
  floorCount: number;
  groundFloorRooms: { count: number; roomType: string }[];
  additionalSpaces: unknown[];
  relationships: unknown[];
  designMethod: string | null;
  createdAtUtc: string;
}

const seedRequirements = (): Requirements => ({
  revisionId: SAMPLE.requirementsRevisionId,
  projectId: PROJECT,
  revisionNumber: 1,
  schemaVersion: '1',
  catalogueVersion: CATALOGUE_VERSION,
  floorCount: 1,
  groundFloorRooms: [
    { count: 1, roomType: 'living' },
    { count: 1, roomType: 'kitchen' },
    { count: 1, roomType: 'bedroom' },
  ],
  additionalSpaces: [],
  relationships: [],
  designMethod: null,
  createdAtUtc: '2026-11-25T08:00:00Z',
});

let requirements = seedRequirements();
let job: ReturnType<typeof makeJob> | null = null;
let serial = 0;
const next = (): string => uid(70000 + ++serial);

const reset = (): void => {
  requirements = seedRequirements();
  job = null;
  serial = 0;
};
registerMockReset(reset);

const mirrored = (floor: PlanFloor): PlanFloor => {
  const flip = (p: { x: number; y: number }) => ({ x: 9 - p.x, y: p.y });
  return {
    ...floor,
    rooms: floor.rooms.map((r) => ({ ...r, polygon: r.polygon.map(flip) })),
    walls: floor.walls.map((w) => ({ ...w, start: flip(w.start), end: flip(w.end) })),
  };
};
/** Swaps x and y, so the same rooms are arranged in a column instead of a row. */
const turned = (floor: PlanFloor): PlanFloor => {
  const swap = (p: { x: number; y: number }) => ({ x: p.y, y: p.x });
  return {
    ...floor,
    rooms: floor.rooms.map((r) => ({ ...r, polygon: r.polygon.map(swap) })),
    walls: floor.walls.map((w) => ({ ...w, start: swap(w.start), end: swap(w.end) })),
  };
};

const area = (room: PlanFloor['rooms'][number]): number => {
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  return (
    Math.round((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) * 100) /
    100
  );
};

function makeJob() {
  const floors = [sampleFloor(), mirrored(sampleFloor()), turned(sampleFloor())];
  const geometry = (floor: PlanFloor) => ({
    schemaVersion: '0.1-draft',
    projectId: PROJECT,
    planId: SAMPLE.planId,
    landRevisionId: SAMPLE.landRevisionId,
    requirementsRevisionId: requirements.revisionId,
    coordinateSystem: COORDINATES,
    floors: [floor],
  });
  return {
    jobId: uid(60001),
    projectId: PROJECT,
    status: 'Succeeded',
    outcome: 'Success',
    reasonCode: null,
    algorithmVersion: 'demo-1',
    evidenceMode: 'UNVERIFIED',
    evidencePackId: null,
    seed: 1234,
    landRevisionId: SAMPLE.landRevisionId,
    requirementsRevisionId: requirements.revisionId,
    createdAtUtc: '2026-11-25T08:05:00Z',
    completedAtUtc: '2026-11-25T08:05:02Z',
    diagnostics: [],
    notice: 'Preliminary planning layouts. Not approved building drawings.',
    candidates: floors.map((floor, i) => ({
      candidateId: uid(61000 + i),
      diversitySignature: `demo-${i + 1}`,
      geometry: geometry(floor),
      geometryHash: `demo-hash-${i + 1}`,
      metrics: {
        floorAreaM2: Math.round(floor.rooms.reduce((n, r) => n + area(r), 0) * 100) / 100,
        footprintAreaM2: 0,
        roomCount: floor.rooms.length,
      },
      ordinal: i + 1,
      rank: i + 1,
      validation: {
        diagnostics: [],
        geometryValid: true,
        hasBlockingIssues: false,
        regulatoryEvidenceStatus: 'UNVERIFIED',
        requirementsMatch: true,
        validationId: uid(62000 + i),
        validatorVersion: 'demo-1',
      },
    })),
  };
}

function compare(j: NonNullable<typeof job>) {
  return {
    schemaVersion: '1',
    jobId: j.jobId,
    projectId: j.projectId,
    landRevisionId: j.landRevisionId,
    requirementsRevisionId: j.requirementsRevisionId,
    alternatives: j.candidates.map((c) => {
      const floor = c.geometry.floors[0]!;
      const byType = new Map<string, { count: number; total: number }>();
      for (const room of floor.rooms) {
        const entry = byType.get(room.type) ?? { count: 0, total: 0 };
        byType.set(room.type, { count: entry.count + 1, total: entry.total + area(room) });
      }
      const total = [...byType.values()].reduce((n, e) => n + e.total, 0);
      return {
        alternativeId: c.candidateId,
        supportedAreaM2: Math.round(total * 100) / 100,
        totalFloorAreaM2: Math.round(total * 100) / 100,
        roomCount: floor.rooms.length,
        wallCount: floor.walls.length,
        openingCount: floor.openings.length,
        roomBreakdown: [...byType].map(([roomType, e]) => ({
          roomType,
          count: e.count,
          totalAreaM2: Math.round(e.total * 100) / 100,
        })),
      };
    }),
    notice: 'Read-only geometric comparison of candidate alternatives; not a regulatory approval.',
  };
}

function selected(plan: ReturnType<typeof replaceMockPlan>): MockReply {
  return ok(
    {
      planId: plan.planId,
      projectId: plan.projectId,
      revisionId: plan.revisionId,
      versionNumber: plan.versionNumber,
      geometryHash: plan.geometryHash,
      landRevisionId: plan.landRevisionId,
      requirementsRevisionId: plan.requirementsRevisionId,
      validation: plan.validation,
      createdAtUtc: plan.createdAtUtc,
      changeSummary: plan.changeSummary,
      notice: plan.notice,
    },
    201,
  );
}

interface Box {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
const boxOf = (points: readonly { x: number; y: number }[]): Box => ({
  x1: Math.min(...points.map((p) => p.x)),
  y1: Math.min(...points.map((p) => p.y)),
  x2: Math.max(...points.map((p) => p.x)),
  y2: Math.max(...points.map((p) => p.y)),
});

/** Demo rule: the rooms must match the requirements and sit inside the land boundary. */
function manualPlan(body: unknown): MockReply {
  const geometry = (
    body as {
      geometry?: { floors?: PlanFloor[]; landRevisionId?: string; requirementsRevisionId?: string };
    }
  ).geometry;
  const floors = geometry?.floors;
  if (!geometry || !floors?.length) return problem(422, 'MANUAL_PLAN_GEOMETRY_REQUIRED');
  if (floors.length !== 1 || floors[0]!.level !== 0) return problem(422, 'FLOOR_SCOPE_UNSUPPORTED');
  if (
    geometry.landRevisionId !== SAMPLE.landRevisionId ||
    geometry.requirementsRevisionId !== requirements.revisionId
  )
    return problem(409, 'STALE_INPUT_REVISIONS');
  const floor = floors[0]!;
  const wanted = new Map(requirements.groundFloorRooms.map((r) => [r.roomType, r.count]));
  const got = new Map<string, number>();
  for (const room of floor.rooms) got.set(room.type, (got.get(room.type) ?? 0) + 1);
  const matches =
    [...wanted].every(([type, count]) => got.get(type) === count) && got.size === wanted.size;
  const inside = floor.rooms.every((r) => {
    const b = boxOf(r.polygon);
    return b.x1 >= 0 && b.y1 >= 0 && b.x2 <= LAND_BOX.width && b.y2 <= LAND_BOX.depth;
  });
  if (!matches || !inside) return problem(422, 'MANUAL_PLAN_VALIDATION_FAILED');
  return selected(replaceMockPlan(geometry as never, 'Manual 2D draft floor plan'));
}

/** The revisions the demo project is on now, so other demo endpoints can check what a request expected. */
export function currentMockRevisions(): {
  landRevisionId: string;
  requirementsRevisionId: string;
  designMethod: string | null;
} {
  return {
    landRevisionId: LAND.landRevisionId,
    requirementsRevisionId: requirements.revisionId,
    designMethod: requirements.designMethod,
  };
}

const handler: MockHandler = ({ path, method, body }) => {
  const m = /^projects\/([^/]+)\/(.*)$/.exec(path);
  if (!m || m[1] !== PROJECT) return null;
  const rest = m[2]!;
  if (rest === 'land' && method === 'GET') return ok(LAND);
  if (rest === 'requirements/catalogue' && method === 'GET') return ok(CATALOGUE);
  if (rest === 'requirements' && method === 'GET') return ok(requirements);
  if (rest === 'requirements' && method === 'PUT') {
    const input = body as Partial<Requirements> & { expectedRevisionId: string | null };
    if (input.expectedRevisionId !== null && input.expectedRevisionId !== requirements.revisionId)
      return problem(409, 'REVISION_CONFLICT');
    requirements = {
      ...requirements,
      revisionId: next(),
      revisionNumber: requirements.revisionNumber + 1,
      floorCount: input.floorCount ?? 1,
      groundFloorRooms: input.groundFloorRooms ?? requirements.groundFloorRooms,
      designMethod: input.designMethod ?? null,
      createdAtUtc: new Date().toISOString(),
    };
    return ok(requirements);
  }
  if (rest === 'design-method' && method === 'PUT') {
    const input = body as {
      expectedRevisionId?: string;
      catalogueVersion?: string;
      designMethod?: string | null;
    };
    if (input.expectedRevisionId !== requirements.revisionId)
      return problem(409, 'REVISION_CONFLICT');
    if (input.catalogueVersion !== CATALOGUE_VERSION)
      return problem(409, 'CATALOGUE_VERSION_MISMATCH');
    if (input.designMethod == null || !CATALOGUE.designMethods.includes(input.designMethod))
      return problem(400, 'VALIDATION_FAILED');
    requirements = {
      ...requirements,
      revisionId: next(),
      revisionNumber: requirements.revisionNumber + 1,
      designMethod: input.designMethod,
      createdAtUtc: new Date().toISOString(),
    };
    return ok(requirements);
  }
  if (rest === 'generation-jobs' && method === 'POST') {
    job = makeJob();
    return ok(job, 201);
  }
  const g = /^generation-jobs\/([^/]+)(?:\/(compare|select))?$/.exec(rest);
  if (g) {
    if (!job || g[1] !== job.jobId) return problem(404, 'NOT_FOUND');
    if (!g[2] && method === 'GET') return ok(job);
    if (g[2] === 'compare' && method === 'GET') return ok(compare(job));
    if (g[2] === 'select' && method === 'POST') {
      const chosen = job.candidates.find(
        (c) => c.candidateId === (body as { alternativeId?: string }).alternativeId,
      );
      if (!chosen) return problem(404, 'NOT_FOUND');
      return selected(
        replaceMockPlan(
          chosen.geometry as never,
          `Saved generated alternative ${chosen.ordinal} (preliminary)`,
        ),
      );
    }
  }
  if (rest === 'plans/manual' && method === 'POST') return manualPlan(body);
  return null;
};

registerMockHandlers(handler);
