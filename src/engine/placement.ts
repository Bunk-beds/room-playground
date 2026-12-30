import {
  closestOnSegment,
  doorSwingPolygon,
  furnitureCorners,
  interiorNormal,
  pillarPolygon,
  pointInPolygon,
  polygonsOverlap,
  radiatorPolygon,
  roomCentroid,
  roomPolygon,
  wallUnit,
  type Pt,
} from "@/engine/geometry";
import { nearestWallGap } from "@/engine/measure";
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
 * Smallest gap (mm) from the rotated footprint to the nearest skirting face,
 * clamped at 0 when the item touches or overlaps it.
 */
export function wallGapMm(plan: RoomPlan, item: PlacedFurniture): number {
  const skirtingMm = plan.design?.skirtingMm ?? DEFAULT_SKIRTING_MM;
  const gap = nearestWallGap(plan, item);
  return gap ? Math.max(0, gap.distanceMm - skirtingMm) : 0;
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
  const walls = plan.walls.map((w) => ({ wall: w, normal: interiorNormal(plan, w) }));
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

/**
 * Find a free spot for a new furniture item: the room centroid, then square
 * rings around it (250 mm steps), each candidate clamped inside the room
 * (skirting/slope aware) and rejected if it overlaps existing obstacle
 * furniture or a door-swing/radiator/pillar zone. Falls back to the centroid.
 * Floor-layer items (rugs) only need to be inside the room.
 */
export function findFreeSpot(
  plan: RoomPlan,
  widthMm: number,
  depthMm: number,
  layer: PlacedFurniture["layer"],
  skirtingMm: number = DEFAULT_SKIRTING_MM,
  design?: SlopeDesign,
): { xMm: number; yMm: number } {
  const centroid = roomCentroid(plan);
  const poly = roomPolygon(plan);
  const base: PlacedFurniture = {
    instanceId: "__candidate__",
    catalogId: null,
    label: "",
    category: "other",
    layer,
    xMm: Math.round(centroid.x),
    yMm: Math.round(centroid.y),
    widthMm,
    depthMm,
    rotationDeg: 0,
    frontClearanceMm: 0,
  };
  const trySpot = (x: number, y: number): { xMm: number; yMm: number } | null => {
    const item = { ...base, xMm: x, yMm: y };
    const res = layer === "floor" ? { xMm: item.xMm, yMm: item.yMm, rotationDeg: 0 } : clampPlacedFurniture(item, plan, skirtingMm, design);
    const placed = { ...item, xMm: res.xMm, yMm: res.yMm };
    const corners = furnitureCorners(placed);
    if (!corners.every((c) => pointInPolygon(c, poly))) return null;
    if (layer === "floor") return { xMm: res.xMm, yMm: res.yMm };
    const zones: Pt[][] = [];
    for (const el of plan.architecturalElements) {
      const swing = doorSwingPolygon(plan, el);
      if (swing) zones.push(swing);
      const rad = radiatorPolygon(plan, el);
      if (rad) zones.push(rad);
      const pil = pillarPolygon(el);
      if (pil) zones.push(pil);
    }
    for (const other of plan.furniture) {
      if (other.layer !== "obstacle") continue;
      if (polygonsOverlap(corners, furnitureCorners(other))) return null;
    }
    for (const z of zones) if (polygonsOverlap(corners, z)) return null;
    return { xMm: res.xMm, yMm: res.yMm };
  };
  const first = trySpot(base.xMm, base.yMm);
  if (first) return first;
  const maxRing = Math.ceil(Math.hypot(roomPolygon(plan).reduce((m, p) => Math.max(m, Math.hypot(p.x - centroid.x, p.y - centroid.y)), 0), 0)) / 250 + 1;
  for (let k = 1; k <= maxRing; k++) {
    const off = k * 250;
    for (const [dx, dy] of [
      [off, 0],
      [0, off],
      [-off, 0],
      [0, -off],
      [off, off],
      [off, -off],
      [-off, off],
      [-off, -off],
    ] as Array<[number, number]>) {
      const spot = trySpot(Math.round(centroid.x + dx), Math.round(centroid.y + dy));
      if (spot) return spot;
    }
  }
  return { xMm: Math.round(centroid.x), yMm: Math.round(centroid.y) };
}
