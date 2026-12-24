import type {
  ArchitecturalElement,
  PlacedFurniture,
  RoomPlan,
  RoomWall,
} from "@/types/room";

export interface Pt {
  x: number;
  y: number;
}

type Rect = Pick<PlacedFurniture, "xMm" | "yMm" | "widthMm" | "depthMm" | "rotationDeg">;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Rotate a point around the origin, clockwise on screen (+y down). */
export function rotatePoint(p: Pt, deg: number): Pt {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

function rectCorners(cx: number, cy: number, w: number, d: number, rot: number, y0 = -d / 2, y1 = d / 2): Pt[] {
  const hw = w / 2;
  const local: Pt[] = [
    { x: -hw, y: y0 },
    { x: hw, y: y0 },
    { x: hw, y: y1 },
    { x: -hw, y: y1 },
  ];
  return local.map((l) => {
    const r = rotatePoint(l, rot);
    return { x: cx + r.x, y: cy + r.y };
  });
}

export function furnitureCorners(item: Rect): Pt[] {
  return rectCorners(item.xMm, item.yMm, item.widthMm, item.depthMm, item.rotationDeg);
}

/** Front clearance zone rectangle, or null when no clearance is set. */
export function clearanceCorners(item: PlacedFurniture): Pt[] | null {
  if (item.frontClearanceMm <= 0) return null;
  return rectCorners(
    item.xMm,
    item.yMm,
    item.widthMm,
    item.depthMm,
    item.rotationDeg,
    item.depthMm / 2,
    item.depthMm / 2 + item.frontClearanceMm,
  );
}

function roomPts(plan: RoomPlan): Pt[] {
  return plan.walls.map((w) => ({ x: w.startMm.x, y: w.startMm.y }));
}

export function pointInRoom(plan: RoomPlan, pt: Pt): boolean {
  return pointInPolygon(pt, roomPts(plan));
}

/** Ray-cast point-in-polygon test; points on an edge count as inside. */
export function pointInPolygon(pt: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (Math.abs((b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x)) < 1e-9 &&
        pt.x >= Math.min(a.x, b.x) - 1e-9 && pt.x <= Math.max(a.x, b.x) + 1e-9 &&
        pt.y >= Math.min(a.y, b.y) - 1e-9 && pt.y <= Math.max(a.y, b.y) + 1e-9) return true;
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function wallLen(w: RoomWall): number {
  return Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y);
}

/** Closed chain, length bounds, and no self-intersection between non-adjacent walls. */
export function validateRoomPolygon(walls: RoomWall[]): { ok: boolean; reason?: string } {
  if (walls.length < 3 || walls.length > 32) return { ok: false, reason: "A room needs 3 to 32 walls" };
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]!;
    const next = walls[(i + 1) % walls.length]!;
    if (Math.hypot(next.startMm.x - w.endMm.x, next.startMm.y - w.endMm.y) > 1) {
      return { ok: false, reason: `Walls ${w.wallId} and ${next.wallId} do not connect` };
    }
    if (wallLen(w) < 300 || wallLen(w) > 25000) {
      return { ok: false, reason: `Wall ${w.wallId} length out of bounds (300..25000 mm)` };
    }
  }
  const segs = walls.map((w) => [
    { x: w.startMm.x, y: w.startMm.y },
    { x: w.endMm.x, y: w.endMm.y },
  ]);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const adjacent = j === i + 1 || (i === 0 && j === segs.length - 1);
      if (adjacent) continue;
      if (segmentsIntersect(segs[i]![0]!, segs[i]![1]!, segs[j]![0]!, segs[j]![1]!)) {
        return { ok: false, reason: "Room polygon crosses itself" };
      }
    }
  }
  return { ok: true };
}

function orient(a: Pt, b: Pt, c: Pt): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

/** True when segments ab and cd cross or touch (including collinear overlap). */
export function segmentsIntersect(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o1 = Math.sign(orient(a, b, c));
  const o2 = Math.sign(orient(a, b, d));
  const o3 = Math.sign(orient(c, d, a));
  const o4 = Math.sign(orient(c, d, b));
  if (o1 !== o2 && o3 !== o4 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0) return true;
  const on = (p: Pt, q: Pt, r: Pt) => Math.abs(orient(p, q, r)) < 1e-9 && Math.min(p.x, q.x) - 1e-9 <= r.x && r.x <= Math.max(p.x, q.x) + 1e-9 && Math.min(p.y, q.y) - 1e-9 <= r.y && r.y <= Math.max(p.y, q.y) + 1e-9;
  return (o1 === 0 && on(a, b, c)) || (o2 === 0 && on(a, b, d)) || (o3 === 0 && on(c, d, a)) || (o4 === 0 && on(c, d, b));
}

/** Strict SAT overlap for two convex polygons; touching edges do not count. */
export function polygonsOverlap(a: Pt[], b: Pt[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]!;
      const p2 = poly[(i + 1) % poly.length]!;
      const axis = { x: -(p2.y - p1.y), y: p2.x - p1.x };
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of a) {
        const v = p.x * axis.x + p.y * axis.y;
        minA = Math.min(minA, v);
        maxA = Math.max(maxA, v);
      }
      for (const p of b) {
        const v = p.x * axis.x + p.y * axis.y;
        minB = Math.min(minB, v);
        maxB = Math.max(maxB, v);
      }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

function ptSegDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Minimum edge-to-edge distance between two polygons (0 when overlapping). */
export function minGapMm(a: Pt[], b: Pt[]): number {
  if (polygonsOverlap(a, b)) return 0;
  let best = Infinity;
  for (const poly of [a, b]) {
    const other = poly === a ? b : a;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      for (let j = 0; j < other.length; j++) {
        best = Math.min(best, ptSegDist(p, other[j]!, other[(j + 1) % other.length]!));
        best = Math.min(best, ptSegDist(q, other[j]!, other[(j + 1) % other.length]!));
        best = Math.min(best, ptSegDist(other[j]!, p, q));
      }
    }
  }
  return best;
}

/** True when segment from-to crosses or enters the polygon. */
export function segmentIntersectsPolygon(from: Pt, to: Pt, poly: Pt[]): boolean {
  if (pointInPolygon(from, poly) || pointInPolygon(to, poly)) return true;
  for (let i = 0; i < poly.length; i++) {
    if (segmentsIntersect(from, to, poly[i]!, poly[(i + 1) % poly.length]!)) return true;
  }
  return false;
}

export function wallById(plan: RoomPlan, wallId?: string): RoomWall | undefined {
  return plan.walls.find((w) => w.wallId === wallId);
}

function wallUnit(w: RoomWall): Pt {
  const len = Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y) || 1;
  return { x: (w.endMm.x - w.startMm.x) / len, y: (w.endMm.y - w.startMm.y) / len };
}

/** Unit normal pointing into the room interior. */
function interiorNormal(plan: RoomPlan, w: RoomWall): Pt {
  const u = wallUnit(w);
  const mid = { x: (w.startMm.x + w.endMm.x) / 2, y: (w.startMm.y + w.endMm.y) / 2 };
  const n1 = { x: -u.y, y: u.x };
  return pointInPolygon({ x: mid.x + n1.x * 50, y: mid.y + n1.y * 50 }, roomPts(plan)) ? n1 : { x: u.y, y: -u.x };
}

export function roomCentroid(plan: RoomPlan): Pt {
  let x = 0, y = 0;
  for (const w of plan.walls) {
    x += w.startMm.x;
    y += w.startMm.y;
  }
  return { x: x / plan.walls.length, y: y / plan.walls.length };
}

export interface WallSpan {
  start: Pt;
  end: Pt;
  wall: RoomWall;
  normal: Pt;
}

/** Portion of a wall occupied by a wall-attached element. */
export function wallSpan(plan: RoomPlan, el: ArchitecturalElement, widthMm?: number): WallSpan | null {
  const wall = wallById(plan, el.wallId);
  if (!wall) return null;
  const width = widthMm ?? el.widthMm;
  const len = Math.hypot(wall.endMm.x - wall.startMm.x, wall.endMm.y - wall.startMm.y);
  const u = wallUnit(wall);
  const offset = Math.min(Math.max(el.offsetMm ?? 0, 0), Math.max(0, len - width));
  const start = { x: wall.startMm.x + u.x * offset, y: wall.startMm.y + u.y * offset };
  const end = { x: start.x + u.x * width, y: start.y + u.y * width };
  return { start, end, wall, normal: interiorNormal(plan, wall) };
}

/** Quarter-circle swing zone for an inward hinged door, or null otherwise. */
export function doorSwingPolygon(plan: RoomPlan, door: ArchitecturalElement): Pt[] | null {
  if (door.type !== "door" || door.doorType !== "hinged" || door.swingDirection !== "inward") return null;
  const span = wallSpan(plan, door);
  if (!span) return null;
  const hinge = door.hingeSide === "left" ? span.start : span.end;
  const freeEnd = door.hingeSide === "left" ? span.end : span.start;
  const along = { x: freeEnd.x - hinge.x, y: freeEnd.y - hinge.y };
  // Pick the 90° rotation of `along` that points into the room.
  const r1 = rotatePoint(along, 90);
  const sign = r1.x * span.normal.x + r1.y * span.normal.y >= 0 ? 90 : -90;
  const pts: Pt[] = [hinge];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const r = rotatePoint(along, (sign * i) / steps);
    pts.push({ x: hinge.x + r.x, y: hinge.y + r.y });
  }
  return pts;
}

export function radiatorPolygon(plan: RoomPlan, el: ArchitecturalElement): Pt[] | null {
  if (el.type !== "radiator") return null;
  const span = wallSpan(plan, el);
  if (!span) return null;
  const depth = el.depthMm ?? 0;
  if (depth <= 0) return null;
  const n = span.normal;
  return [
    span.start,
    span.end,
    { x: span.end.x + n.x * depth, y: span.end.y + n.y * depth },
    { x: span.start.x + n.x * depth, y: span.start.y + n.y * depth },
  ];
}

export function pillarPolygon(el: ArchitecturalElement): Pt[] | null {
  if (el.type !== "pillar" || el.xMm === undefined || el.yMm === undefined) return null;
  return rectCorners(el.xMm, el.yMm, el.widthMm, el.depthMm ?? el.widthMm, el.rotationDeg ?? 0);
}

export type CollisionKind = "outside-room" | "overlap" | "door-swing" | "radiator" | "pillar";

export interface Collision {
  itemId: string;
  kind: CollisionKind;
  withId?: string;
}

export function detectCollisions(plan: RoomPlan): Collision[] {
  const out: Collision[] = [];
  const obstacles = plan.furniture.filter((f) => f.layer === "obstacle");
  const polys = new Map<string, Pt[]>();
  for (const f of obstacles) polys.set(f.instanceId, furnitureCorners(f));

  const zones: Array<{ id: string; kind: CollisionKind; poly: Pt[] }> = [];
  for (const el of plan.architecturalElements) {
    const swing = doorSwingPolygon(plan, el);
    if (swing) zones.push({ id: el.id, kind: "door-swing", poly: swing });
    const rad = radiatorPolygon(plan, el);
    if (rad) zones.push({ id: el.id, kind: "radiator", poly: rad });
    const pil = pillarPolygon(el);
    if (pil) zones.push({ id: el.id, kind: "pillar", poly: pil });
  }

  for (const f of obstacles) {
    const corners = polys.get(f.instanceId)!;
    if (!corners.every((c) => pointInRoom(plan, c))) {
      out.push({ itemId: f.instanceId, kind: "outside-room" });
    }
    for (const z of zones) {
      if (polygonsOverlap(corners, z.poly)) {
        out.push({ itemId: f.instanceId, kind: z.kind, withId: z.id });
      }
    }
  }
  for (let i = 0; i < obstacles.length; i++) {
    for (let j = i + 1; j < obstacles.length; j++) {
      const a = obstacles[i]!;
      const b = obstacles[j]!;
      if (polygonsOverlap(polys.get(a.instanceId)!, polys.get(b.instanceId)!)) {
        out.push({ itemId: a.instanceId, kind: "overlap", withId: b.instanceId });
      }
    }
  }
  return out;
}

/** Ray from a point along a direction (deg, 0 = +y front), stopped by obstacles. */
export function castRay(from: Pt, dirDeg: number, maxDistMm: number, blockers: Pt[][]): { to: Pt; blocked: boolean } {
  const dir = rotatePoint({ x: 0, y: 1 }, dirDeg);
  const to = { x: from.x + dir.x * maxDistMm, y: from.y + dir.y * maxDistMm };
  for (const poly of blockers) {
    if (segmentIntersectsPolygon(from, to, poly)) return { to, blocked: true };
  }
  return { to, blocked: false };
}