import type { PlacedFurniture, RoomPlan } from "@/types/room";
import { furnitureCorners, type Pt } from "@/engine/geometry";

/** Closest points between segments ab and cd, plus their distance. */
export function segSegClosest(a: Pt, b: Pt, c: Pt, d: Pt): { pa: Pt; pb: Pt; dist: number } {
  // sample-free exact solution: test the 4 endpoint-to-segment projections
  const candidates: { pa: Pt; pb: Pt; dist: number }[] = [];
  const proj = (p: Pt, s: Pt, t: Pt): Pt => {
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    const len2 = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / len2));
    return { x: s.x + u * dx, y: s.y + u * dy };
  };
  for (const p of [a, b]) {
    const q = proj(p, c, d);
    candidates.push({ pa: p, pb: q, dist: Math.hypot(p.x - q.x, p.y - q.y) });
  }
  for (const q of [c, d]) {
    const p = proj(q, a, b);
    candidates.push({ pa: p, pb: q, dist: Math.hypot(p.x - q.x, p.y - q.y) });
  }
  // true segment-segment closest approach can also occur interior-interior only
  // for parallel segments; handle that case explicitly
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const cross = abx * cdy - aby * cdx;
  if (Math.abs(cross) > 1e-9) {
    // non-parallel: interior contact only if segments cross, distance 0 there
    const denom = cross;
    const t = ((c.x - a.x) * cdy - (c.y - a.y) * cdx) / denom;
    const u = ((c.x - a.x) * aby - (c.y - a.y) * abx) / denom;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
      const p = { x: a.x + t * abx, y: a.y + t * aby };
      return { pa: p, pb: p, dist: 0 };
    }
  } else {
    // parallel: project c onto ab
    const p = proj(c, a, b);
    candidates.push({ pa: p, pb: c, dist: Math.hypot(p.x - c.x, p.y - c.y) });
  }
  let best = candidates[0]!;
  for (const cand of candidates) if (cand.dist < best.dist) best = cand;
  return best;
}

function polyEdges(poly: Pt[]): [Pt, Pt][] {
  const edges: [Pt, Pt][] = [];
  for (let i = 0; i < poly.length; i++) edges.push([poly[i]!, poly[(i + 1) % poly.length]!]);
  return edges;
}

export interface GapMeasure {
  distanceMm: number;
  /** point on the measured item */
  from: Pt;
  /** point on the target (wall segment or other furniture edge) */
  to: Pt;
  targetId: string;
}

/** Nearest gap from an item to any wall, with the closest-contact points. */
export function nearestWallGap(plan: RoomPlan, item: PlacedFurniture): GapMeasure | null {
  const edges = polyEdges(furnitureCorners(item));
  let best: GapMeasure | null = null;
  for (const w of plan.walls) {
    for (const [a, b] of edges) {
      const m = segSegClosest(a, b, w.startMm, w.endMm);
      if (!best || m.dist < best.distanceMm)
        best = { distanceMm: m.dist, from: m.pa, to: m.pb, targetId: w.wallId };
    }
  }
  return best;
}

/** Nearest gap from an item to any other furniture item (obstacles only). */
export function nearestObstacleGap(plan: RoomPlan, item: PlacedFurniture): GapMeasure | null {
  const edges = polyEdges(furnitureCorners(item));
  let best: GapMeasure | null = null;
  for (const other of plan.furniture) {
    if (other.instanceId === item.instanceId) continue;
    if (other.layer !== "obstacle" || item.layer !== "obstacle") continue;
    for (const [a, b] of edges) {
      for (const [c, d] of polyEdges(furnitureCorners(other))) {
        const m = segSegClosest(a, b, c, d);
        if (!best || m.dist < best.distanceMm)
          best = { distanceMm: m.dist, from: m.pa, to: m.pb, targetId: other.instanceId };
      }
    }
  }
  return best;
}

/** Room floor area in mm² via the shoelace formula over the wall polygon. */
export function roomAreaMm2(plan: RoomPlan): number {
  const pts = plan.walls.map((w) => w.startMm);
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    sum += p.x * q.y - q.x * p.y;
  }
  return Math.abs(sum) / 2;
}

/** Share of the room floor covered by furniture footprints (0..1, clamped). */
export function floorCoverage(plan: RoomPlan): number {
  const area = roomAreaMm2(plan);
  if (area <= 0) return 0;
  const used = plan.furniture.reduce((acc, f) => acc + f.widthMm * f.depthMm, 0);
  return Math.min(1, used / area);
}