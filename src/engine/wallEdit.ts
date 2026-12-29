import type { RoomPlan, RoomWall } from "@/types/room";
import { pointInPolygon, type Pt } from "./geometry";

/** Schema limits from RoomWallSchema; edits outside them would fail validation. */
const MIN_WALL_MM = 300;
const MAX_WALL_MM = 25000;

const NEAR_MM = 0.5;
const near = (a: Pt, b: Pt) => Math.abs(a.x - b.x) <= NEAR_MM && Math.abs(a.y - b.y) <= NEAR_MM;

export function wallLengthMm(w: RoomWall): number {
  return Math.round(Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y));
}

/** Unique polygon vertices (a vertex shared by two walls is listed once). */
export function roomVertices(plan: RoomPlan): Pt[] {
  const out: Pt[] = [];
  for (const w of plan.walls) {
    if (!out.some((p) => near(p, w.startMm))) out.push(w.startMm);
  }
  return out;
}

/** Move the wall's end point along its own direction to an exact length (start stays put).
 *  When the next wall is perpendicular, shift it (and the wall meeting its far end)
 *  by the same delta so a rectangle stays a rectangle; the chain always stays closed. */
export function setWallLength(plan: RoomPlan, wallId: string, lengthMm: number): RoomWall[] {
  const len = Math.round(Math.min(MAX_WALL_MM, Math.max(MIN_WALL_MM, lengthMm)));
  const target = plan.walls.find((w) => w.wallId === wallId);
  if (!target) return plan.walls;
  const cur = wallLengthMm(target);
  if (cur === 0 || cur === len) return plan.walls;
  const t = len / cur;
  const newEnd: Pt = {
    x: Math.round(target.startMm.x + (target.endMm.x - target.startMm.x) * t),
    y: Math.round(target.startMm.y + (target.endMm.y - target.startMm.y) * t),
  };
  const dx = newEnd.x - target.endMm.x;
  const dy = newEnd.y - target.endMm.y;
  const oldEnd = target.endMm;
  const nextWall = plan.walls.find((w) => w.wallId !== wallId && near(w.startMm, oldEnd));
  const nextLen = nextWall ? Math.hypot(nextWall.endMm.x - nextWall.startMm.x, nextWall.endMm.y - nextWall.startMm.y) : 0;
  const perpendicular =
    !!nextWall && nextLen > 0 &&
    Math.abs(((target.endMm.x - target.startMm.x) / cur) * ((nextWall.endMm.x - nextWall.startMm.x) / nextLen) +
      ((target.endMm.y - target.startMm.y) / cur) * ((nextWall.endMm.y - nextWall.startMm.y) / nextLen)) < 0.05;
  const shift = (p: Pt): Pt => ({ x: Math.round(p.x + dx), y: Math.round(p.y + dy) });
  return plan.walls.map((w) => {
    if (w.wallId === wallId) return { ...w, endMm: newEnd };
    if (perpendicular && nextWall && w.wallId === nextWall.wallId) {
      return { ...w, startMm: newEnd, endMm: shift(w.endMm) };
    }
    let { startMm, endMm } = w;
    if (perpendicular && nextWall) {
      if (near(startMm, nextWall.endMm)) startMm = shift(startMm);
      if (near(endMm, nextWall.endMm)) endMm = shift(endMm);
    }
    if (near(startMm, oldEnd)) startMm = newEnd;
    return startMm === w.startMm && endMm === w.endMm ? w : { ...w, startMm, endMm };
  });
}

/** Snap a dragged vertex to 90° alignment with its two neighbours: the
 *  start of the wall ending at `from` and the end of the wall starting at `from`.
 *  Each axis snaps independently to the closest neighbour coordinate within threshold. */
export function snapVertexOrtho(plan: RoomPlan, from: Pt, rawTo: Pt, thresholdMm = 80): Pt {
  const prev = plan.walls.find((w) => near(w.endMm, from));
  const next = plan.walls.find((w) => near(w.startMm, from));
  const neighbours: Pt[] = [];
  if (prev) neighbours.push(prev.startMm);
  if (next) neighbours.push(next.endMm);
  const snap = (value: number, key: "x" | "y"): number => {
    let best: number | undefined;
    let bestDist = thresholdMm;
    for (const n of neighbours) {
      const d = Math.abs(value - n[key]);
      if (d <= bestDist) {
        best = n[key];
        bestDist = d;
      }
    }
    return best ?? value;
  };
  return { x: snap(rawTo.x, "x"), y: snap(rawTo.y, "y") };
}

function wallsWithinBounds(walls: RoomWall[]): boolean {
  return walls.every((w) => {
    const len = wallLengthMm(w);
    return len >= MIN_WALL_MM && len <= MAX_WALL_MM;
  });
}

/** Move a vertex to a new point; the neighbouring wall sharing that vertex
 *  moves with it so the polygon stays closed. */
export function moveVertex(plan: RoomPlan, from: Pt, to: Pt): RoomWall[] {
  const next = plan.walls.map((w) => ({
    ...w,
    startMm: near(w.startMm, from) ? to : w.startMm,
    endMm: near(w.endMm, from) ? to : w.endMm,
  }));
  return wallsWithinBounds(next) ? next : plan.walls;
}

/** Translate an entire wall by (dx, dy); both adjacent walls stretch/shrink
 *  with its endpoints so the room polygon stays closed. */
export function moveWall(plan: RoomPlan, wallId: string, dx: number, dy: number): RoomWall[] {
  const target = plan.walls.find((w) => w.wallId === wallId);
  if (!target || (dx === 0 && dy === 0)) return plan.walls;
  const s = target.startMm;
  const e = target.endMm;
  const shift = (p: Pt): Pt =>
    near(p, s) || near(p, e) ? { x: Math.round(p.x + dx), y: Math.round(p.y + dy) } : p;
  const next = plan.walls.map((w) => ({
    ...w,
    startMm: shift(w.startMm),
    endMm: shift(w.endMm),
  }));
  return wallsWithinBounds(next) ? next : plan.walls;
}

/** Split a wall at the projected click point. Returns null when the point is
 *  too close to an existing vertex or the wall is degenerate. */
export function addVertexAt(plan: RoomPlan, wallId: string, point: Pt): RoomWall[] | null {
  const idx = plan.walls.findIndex((w) => w.wallId === wallId);
  if (idx < 0) return null;
  const w = plan.walls[idx]!;
  const dx = w.endMm.x - w.startMm.x;
  const dy = w.endMm.y - w.startMm.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return null;
  const t = ((point.x - w.startMm.x) * dx + (point.y - w.startMm.y) * dy) / len2;
  if (t <= 0.08 || t >= 0.92) return null;
  const cut: Pt = {
    x: Math.round(w.startMm.x + dx * t),
    y: Math.round(w.startMm.y + dy * t),
  };
  if (near(cut, w.startMm) || near(cut, w.endMm)) return null;
  const second: RoomWall = {
    wallId: `${w.wallId}-v${Date.now().toString(36)}`,
    startMm: cut,
    endMm: w.endMm,
  };
  const first: RoomWall = { ...w, endMm: cut };
  return [...plan.walls.slice(0, idx), first, second, ...plan.walls.slice(idx + 1)];
}

/** Cut an orthogonal bay at a vertex dragged outward; null when not applicable.
 *  Corner vertex: the leg continuing the incoming wall's axis comes first.
 *  Mid-wall (split) vertex: prev and next are collinear, so a rectangular
 *  three-leg bump is cut instead. Either way every wall stays axis-aligned and
 *  the loop closed. Returns null when the result would break wall length bounds. */
export function extendVertexBay(plan: RoomPlan, from: Pt, rawTo: Pt): RoomWall[] | null {
  const d = { x: Math.round(rawTo.x - from.x), y: Math.round(rawTo.y - from.y) };
  const p2 = { x: from.x + d.x, y: from.y + d.y };
  if (pointInPolygon(p2, roomVertices(plan))) return null;
  const lx = Math.abs(d.x);
  const ly = Math.abs(d.y);
  if (lx < MIN_WALL_MM && ly < MIN_WALL_MM) return null;
  if (lx < MIN_WALL_MM || ly < MIN_WALL_MM) return moveVertex(plan, from, p2);
  const prev = plan.walls.find((w) => near(w.endMm, from));
  const next = plan.walls.find((w) => near(w.startMm, from));
  if (!prev || !next || prev.wallId === next.wallId) return null;
  const existing = new Set(plan.walls.map((w) => w.wallId));
  const suffix =
    existing.has(`${prev.wallId}-b1`) || existing.has(`${prev.wallId}-b2`) || existing.has(`${prev.wallId}-b3`)
      ? Date.now().toString(36)
      : "";
  const prevVert = prev.startMm.x === prev.endMm.x;
  const nextVert = next.startMm.x === next.endMm.x;
  let bay: RoomWall[];
  let prevWall: RoomWall;
  let nextStart: Pt;
  if (prevVert === nextVert) {
    // Mid-wall vertex (split wall): prev and next lie on the same straight
    // line, so a two-leg staircase cannot reconnect on it; cut a three-leg
    // rectangular bump instead.
    const a = prevVert ? { x: p2.x, y: from.y } : { x: from.x, y: p2.y };
    const c = prevVert ? { x: from.x, y: p2.y } : { x: p2.x, y: from.y };
    bay = [
      { wallId: `${prev.wallId}-b1${suffix}`, startMm: from, endMm: a },
      { wallId: `${prev.wallId}-b2${suffix}`, startMm: a, endMm: p2 },
      { wallId: `${prev.wallId}-b3${suffix}`, startMm: p2, endMm: c },
    ];
    prevWall = prev;
    nextStart = c;
  } else {
    // Natural corner: the leg continuing the incoming wall's axis comes first.
    const horizFirst = !prevVert;
    const p1 = horizFirst ? { x: p2.x, y: from.y } : { x: from.x, y: p2.y };
    const p3 = horizFirst ? { x: from.x, y: p2.y } : { x: p2.x, y: from.y };
    bay = [
      { wallId: `${prev.wallId}-b1${suffix}`, startMm: p1, endMm: p2 },
      { wallId: `${prev.wallId}-b2${suffix}`, startMm: p2, endMm: p3 },
    ];
    prevWall = { ...prev, endMm: p1 };
    nextStart = p3;
  }
  const walls = plan.walls.flatMap((w) => {
    if (w.wallId === prev.wallId) return [prevWall, ...bay];
    if (w.wallId === next.wallId) return [{ ...w, startMm: nextStart }];
    return [w];
  });
  // ponytail: no self-intersection test beyond bounds + outside checks; reflex-vertex
  // bays are best-effort (upgrade: segment-intersection guard if users report broken loops).
  return wallsWithinBounds(walls) ? walls : null;
}

/** Snap each wall's end onto the next wall's start so a loop saved broken
 *  (e.g. by the pre-orthogonal-resize build, which moved only endMm) loads as
 *  a closed polygon. The starts are the corners the user dragged, so they are
 *  never moved; closed loops pass through unchanged. */
export function closeWallLoop(walls: RoomWall[]): RoomWall[] {
  return walls.map((w, i) => {
    const next = walls[(i + 1) % walls.length]!;
    return near(w.endMm, next.startMm) ? w : { ...w, endMm: { ...next.startMm } };
  });
}

/** Remove a shared vertex by merging the two walls that meet there into one.
 *  Returns null when fewer than 3 walls remain or the point is not a shared vertex. */
export function removeVertexAt(plan: RoomPlan, vertex: Pt): RoomWall[] | null {
  if (plan.walls.length <= 3) return null;
  const prev = plan.walls.find((w) => near(w.endMm, vertex));
  const next = plan.walls.find((w) => near(w.startMm, vertex));
  if (!prev || !next || prev.wallId === next.wallId) return null;
  const merged: RoomWall = { wallId: next.wallId, startMm: prev.startMm, endMm: next.endMm };
  return plan.walls.flatMap((w) => {
    if (w.wallId === prev.wallId) return [];
    if (w.wallId === next.wallId) return [merged];
    return [w];
  });
}