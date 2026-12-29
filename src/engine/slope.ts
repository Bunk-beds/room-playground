import { furnitureCorners, type Pt } from "@/engine/geometry";
import type { Design, PlacedFurniture, RoomPlan } from "@/types/room";

// Physical model (locked): a "slanted house". The FLOOR plane tilts by
// design.floorSlopeDeg about the horizontal axis perpendicular to the descent;
// WALLS stay vertical. Furniture stands on the sloped floor, so its base plane
// tilts with it. In top-down 2D that means the silhouette keeps its width, the
// depth along the descent axis projects to depth * cos(s), and the TOP edge
// overhangs the base footprint by height * sin(s) toward the downhill side.
// Consequence: flush placement against a DOWNHILL wall must keep the tilted top
// edge off the wall (base stops further out); against an UPHILL wall the base
// may reach the wall and the top edge leans away, leaving a gap at the top of
// the wall face.

type SlopeDesign = Pick<Design, "floorSlopeDeg" | "floorSlopeAxis">;

const rad = (deg: number) => (deg * Math.PI) / 180;

// Floor tilt in radians from a design's floorSlopeDeg.
export function slopeRad(design: Pick<Design, "floorSlopeDeg">): number {
  return rad(design.floorSlopeDeg);
}

// Unit plan vector the floor descends toward ("x" or "y" axis, positive direction).
export function descentUnit(design: SlopeDesign): Pt {
  return design.floorSlopeAxis === "y" ? { x: 0, y: 1 } : { x: 1, y: 0 };
}

// Room centroid: mean of the wall start vertices, in mm.
export function roomCentroidMm(plan: RoomPlan): Pt {
  let x = 0;
  let y = 0;
  for (const w of plan.walls) {
    x += w.startMm.x;
    y += w.startMm.y;
  }
  const n = plan.walls.length || 1;
  return { x: x / n, y: y / n };
}

// Floor height change at plan point p relative to the room centroid, mm.
// Positive downhill (larger dot(p - c, u)); 0 when the slope is 0.
export function floorDropMm(design: SlopeDesign, plan: RoomPlan, p: Pt): number {
  const s = slopeRad(design);
  if (s === 0) return 0;
  const u = descentUnit(design);
  const c = roomCentroidMm(plan);
  return Math.tan(s) * ((p.x - c.x) * u.x + (p.y - c.y) * u.y);
}

// Overhang of the tilted top edge past the base footprint, mm; positive toward
// downhill along descentUnit. 0 when heightMm is unset or the slope is 0.
export function slopeOverhangMm(
  item: Pick<PlacedFurniture, "heightMm">,
  design: Pick<Design, "floorSlopeDeg">,
): number {
  return (item.heightMm ?? 0) * Math.sin(slopeRad(design));
}

// {rad, ux, uy} bundle so UI consumers get the whole slope description in one call.
export function floorSlopeOf(design: SlopeDesign): { rad: number; ux: number; uy: number } {
  const u = descentUnit(design);
  return { rad: slopeRad(design), ux: u.x, uy: u.y };
}

// Top-down silhouette corners the placement clamp must use on a sloped floor:
// base footprint corners with the two on the downhill-most base edge pushed
// `slopeOverhangMm` further along the descent. Flat items (rug, mirror) and a
// zero slope return the base corners unchanged. `plan` is unused today (the
// silhouette needs no centroid); it stays in the signature for symmetry with
// floorDropMm.
// ponytail: top-down silhouette is an approximation of the 3D tilt; refine
// with a true projected-top rectangle (depth * cos(s)) if placement ever needs it.
export function silhouetteCorners(
  item: PlacedFurniture,
  plan: RoomPlan | undefined,
  design: SlopeDesign,
): Pt[] {
  const base = furnitureCorners(item);
  // Mirrors placement.isPlacementExempt; inline to keep slope.ts dependency-free.
  if (slopeRad(design) === 0 || item.category === "rug" || item.category === "mirror") return base;
  const u = descentUnit(design);
  const overhang = slopeOverhangMm(item, design);
  // The two corners with the largest projection along the descent are always
  // adjacent, i.e. the downhill-most base edge (ties included when the item is
  // axis-aligned with the descent).
  const dots = base.map((c) => c.x * u.x + c.y * u.y);
  const sorted = dots.map((d, i) => ({ d, i })).sort((a, b) => b.d - a.d);
  const extend = new Set([sorted[0]!.i, sorted[1]!.i]);
  return base.map((c, i) =>
    extend.has(i) ? { x: c.x + u.x * overhang, y: c.y + u.y * overhang } : c,
  );
}
