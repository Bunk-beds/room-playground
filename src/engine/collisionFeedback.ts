import type { ArchitecturalElement, PlacedFurniture, RoomPlan } from "@/types/room";
import type { Pt } from "@/engine/geometry";
import {
  doorSwingPolygon,
  furnitureCorners,
  pillarPolygon,
  polygonsOverlap,
  radiatorPolygon,
} from "@/engine/geometry";

// Architectural elements carry no label field, so zones are named by type.
function zoneOf(plan: RoomPlan, el: ArchitecturalElement): { poly: Pt[]; label: string } | null {
  if (el.type === "door") {
    const poly = doorSwingPolygon(plan, el);
    return poly ? { poly, label: "door swing" } : null;
  }
  if (el.type === "radiator") {
    const poly = radiatorPolygon(plan, el);
    return poly ? { poly, label: "radiator" } : null;
  }
  if (el.type === "pillar") {
    const poly = pillarPolygon(el);
    return poly ? { poly, label: "pillar" } : null;
  }
  return null;
}

/**
 * Labels of everything the item's footprint would overlap at a live position:
 * other obstacle items plus door-swing/radiator/pillar zones. Mirrors
 * detectCollisions semantics (obstacles only; floor-layer items like rugs are
 * exempt), but answers for a hypothetical placement instead of the whole plan.
 */
export function overlappingLabels(
  plan: RoomPlan,
  item: PlacedFurniture,
  xMm: number,
  yMm: number,
  rotationDeg: number,
): string[] {
  if (item.layer !== "obstacle") return [];
  const corners = furnitureCorners({ ...item, xMm, yMm, rotationDeg });
  const out: string[] = [];
  for (const other of plan.furniture) {
    if (other.instanceId === item.instanceId || other.layer !== "obstacle") continue;
    if (polygonsOverlap(corners, furnitureCorners(other))) out.push(other.label);
  }
  for (const el of plan.architecturalElements) {
    const zone = zoneOf(plan, el);
    if (zone && polygonsOverlap(corners, zone.poly)) out.push(zone.label);
  }
  return out;
}
