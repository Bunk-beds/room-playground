import { furnitureCorners, pointInPolygon, type Pt } from "@/engine/geometry";
import { silhouetteCorners } from "@/engine/slope";
import type { Design, PlacedFurniture, RoomPlan, RoomWall } from "@/types/room";

type SlopeDesign = Pick<Design, "floorSlopeDeg" | "floorSlopeAxis">;

export const DEFAULT_SKIRTING_MM = 15;

/** Rugs and mirrors may overhang / touch the wall line; everything else stops at the skirting face. */
export function isPlacementExempt(item: Pick<PlacedFurniture, "category">): boolean {
  return item.category === "rug" || item.category === "mirror";
}

interface PlacementResult {
  xMm: number;
  yMm: number;
  rotationDeg: number;
}

function roomPolygon(plan: RoomPlan): Pt[] {
  return plan.walls.map((w) => ({ x: w.startMm.x, y: w.startMm.y }));
}

function wallUnit(w: RoomWall): Pt {
  const len = Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y) || 1;
  return { x: (w.endMm.x - w.startMm.x) / len, y: (w.endMm.y - w.startMm.y) / len };
}

/** Unit normal pointing into the room interior (same probe trick as geometry.wallSpan). */
export function interiorNormal(plan: RoomPlan, w: RoomWall, poly: Pt[]): Pt {
  const u = wallUnit(w);
  const mid = { x: (w.startMm.x + w.endMm.x) / 2, y: (w.startMm.y + w.endMm.y) / 2 };
  const n1 = { x: -u.y, y: u.x };
  return pointInPolygon({ x: mid.x + n1.x * 50, y: mid.y + n1.y * 50 }, poly) ? n1 : { x: -n1.x, y: -n1.y };
}

function closestOnSegment(p: Pt, a: Pt, b: Pt): { point: Pt; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  const point = { x: a.x + t * dx, y: a.y + t * dy };
  return { point, dist: Math.hypot(p.x - point.x, p.y - point.y) };
}

/** Wall segment closest to the item's center point, or null when there are no walls. */
export function nearestWall(plan: RoomPlan, item: PlacedFurniture): RoomWall | null {
  let best: RoomWall | null = null;
  let bestDist = Infinity;
  for (const w of plan.walls) {
    const d = closestOnSegment({ x: item.xMm, y: item.yMm }, w.startMm, w.endMm).dist;
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best;
}

/**
 * Move the item (rotation unchanged) so its rotation-aware bounding polygon
 * lies fully inside the room, keeping every corner at least `skirtingMm`
 * from the nearest wall segment. No-op when already inside. Exempt
 * categories (rug, mirror) are returned untouched. With a `design` whose
 * floorSlopeDeg > 0 the clamp uses the tilted top-edge silhouette (see
 * slope.silhouetteCorners) so the top edge clears downhill walls.
 *
 * ponytail: one-corner-at-a-time relaxation, capped at 500 steps — fine for
 * drag-commit; if an item is bigger than the room it just stops best-effort.
 */
export function clampPlacedFurniture(
  item: PlacedFurniture,
  plan: RoomPlan,
  skirtingMm: number = DEFAULT_SKIRTING_MM,
  design?: SlopeDesign,
): PlacementResult {
  const unchanged: PlacementResult = { xMm: item.xMm, yMm: item.yMm, rotationDeg: item.rotationDeg };
  if (isPlacementExempt(item)) return unchanged;
  const poly = roomPolygon(plan);
  const walls = plan.walls.map((w) => ({ wall: w, normal: interiorNormal(plan, w, poly) }));
  let x = item.xMm;
  let y = item.yMm;
  let changed = false;

  for (let step = 0; step < 500; step++) {
    const placed = { ...item, xMm: x, yMm: y };
    // On a sloped floor the clamp works on the tilted top-edge silhouette;
    // without design (or at slope 0) this is the plain base footprint.
    const corners = design
      ? silhouetteCorners(placed, plan, design)
      : furnitureCorners(placed);
    let push: Pt | null = null;
    for (const corner of corners) {
      // Nearest wall segment decides the push: segment-aware, so a concave
      // (L-shaped) room's wall extensions don't clamp the far leg.
      let best: { dist: number; point: Pt; normal: Pt } | null = null;
      for (const { wall, normal } of walls) {
        const c = closestOnSegment(corner, wall.startMm, wall.endMm);
        if (!best || c.dist < best.dist) best = { dist: c.dist, point: c.point, normal };
      }
      if (!best) break;
      if (!pointInPolygon(corner, poly)) {
        // Drag onto the boundary first; the skirting pass below then backs it off.
        push = { x: best.point.x - corner.x, y: best.point.y - corner.y };
      } else if (best.dist < skirtingMm) {
        push = { x: best.normal.x * (skirtingMm - best.dist), y: best.normal.y * (skirtingMm - best.dist) };
      }
      if (push) break;
    }
    if (!push) break;
    x += push.x;
    y += push.y;
    changed = true;
  }
  return changed ? { xMm: Math.round(x), yMm: Math.round(y), rotationDeg: item.rotationDeg } : unchanged;
}

/**
 * Position where the item's face (supporting line perpendicular to the wall)
 * contacts the wall's skirting face: the wall line offset inward by
 * `skirtingMm`. Rotation unchanged; no-op for exempt categories. The interior
 * side is taken from the item's current position relative to the wall. With a
 * `design` whose floorSlopeDeg > 0 the contact distance is measured from the
 * tilted top-edge silhouette instead of the base footprint.
 */
export function stopAtWall(
  item: PlacedFurniture,
  wall: RoomWall,
  skirtingMm: number = DEFAULT_SKIRTING_MM,
  design?: SlopeDesign,
): PlacementResult {
  const unchanged: PlacementResult = { xMm: item.xMm, yMm: item.yMm, rotationDeg: item.rotationDeg };
  if (isPlacementExempt(item)) return unchanged;
  const u = wallUnit(wall);
  let n: Pt = { x: -u.y, y: u.x };
  const mid = { x: (wall.startMm.x + wall.endMm.x) / 2, y: (wall.startMm.y + wall.endMm.y) / 2 };
  if ((item.xMm - mid.x) * n.x + (item.yMm - mid.y) * n.y < 0) n = { x: -n.x, y: -n.y };
  // plan is unused by silhouetteCorners (no centroid needed); stopAtWall has no plan.
  const corners = design ? silhouetteCorners(item, undefined, design) : furnitureCorners(item);
  const minDist = Math.min(
    ...corners.map((c) => (c.x - wall.startMm.x) * n.x + (c.y - wall.startMm.y) * n.y),
  );
  const shift = skirtingMm - minDist;
  return { xMm: Math.round(item.xMm + n.x * shift), yMm: Math.round(item.yMm + n.y * shift), rotationDeg: item.rotationDeg };
}
