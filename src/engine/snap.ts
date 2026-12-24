import { furnitureCorners } from "@/engine/geometry";
import type { PlacedFurniture, RoomPlan, RoomWall } from "@/types/room";

export interface SnapGuide {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: "wall" | "align";
}

export interface SnapResult {
  xMm: number;
  yMm: number;
  guides: SnapGuide[];
}

function halfExtents(item: PlacedFurniture): { hw: number; hh: number } {
  const corners = furnitureCorners({ ...item, xMm: 0, yMm: 0 });
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  return {
    hw: (Math.max(...xs) - Math.min(...xs)) / 2,
    hh: (Math.max(...ys) - Math.min(...ys)) / 2,
  };
}

// One axis candidate: snap `feature` (dragged center/edge along the axis)
// to `target`, moving the center to `target + delta`. `extra` carries
// whatever the caller needs to build the guide.
interface SnapCandidate<T> {
  feature: number;
  target: number;
  delta: number;
  extra: T;
}

// Nearest candidate within threshold; first wins on ties (strict <),
// scanning in candidate order, exactly as the old per-axis loops did.
function bestSnap<T>(
  candidates: Iterable<SnapCandidate<T>>,
  threshold: number,
): { dist: number; pos: number; extra: T } | undefined {
  let best: { dist: number; pos: number; extra: T } | undefined;
  for (const c of candidates) {
    const dist = Math.abs(c.feature - c.target);
    if (dist <= threshold && (!best || dist < best.dist)) {
      best = { dist, pos: c.target + c.delta, extra: c.extra };
    }
  }
  return best;
}

// Item-to-item alignment candidates for one axis: every target
// (other's center/edges) × every feature (center/edges of dragged item).
function alignCandidates<T>(
  raw: number,
  h: number,
  center: number,
  oh: number,
  extra: T,
): SnapCandidate<T>[] {
  const targets = [center, center - oh, center + oh];
  const features: Array<[number, number]> = [
    [raw, 0],
    [raw - h, h],
    [raw + h, -h],
  ];
  return targets.flatMap((target) =>
    features.map(([feature, delta]) => ({ feature, target, delta, extra })),
  );
}

export function snapFurniturePosition(
  plan: RoomPlan,
  item: PlacedFurniture,
  rawX: number,
  rawY: number,
  opts?: {
    snapEnabled?: boolean;
    gridMm?: number;
    wallThresholdMm?: number;
    alignThresholdMm?: number;
  },
): SnapResult {
  if (opts?.snapEnabled === false) {
    return { xMm: Math.round(rawX), yMm: Math.round(rawY), guides: [] };
  }

  const gridMm = opts?.gridMm ?? 50;
  const wallThresholdMm = opts?.wallThresholdMm ?? 90;
  const alignThresholdMm = opts?.alignThresholdMm ?? 60;
  const { hw, hh } = halfExtents(item);
  const guides: SnapGuide[] = [];

  let xMm: number | undefined;
  let yMm: number | undefined;

  // Wall snap: vertical walls (axis-aligned only).
  const bestX = bestSnap(
    plan.walls.flatMap((w: RoomWall) =>
      Math.abs(w.startMm.x - w.endMm.x) >= 1
        ? []
        : [
            { feature: rawX - hw, target: w.startMm.x, delta: hw, extra: w },
            { feature: rawX + hw, target: w.startMm.x, delta: -hw, extra: w },
          ],
    ),
    wallThresholdMm,
  );
  if (bestX) {
    xMm = Math.round(bestX.pos);
    const w = bestX.extra;
    guides.push({ x1: w.startMm.x, y1: w.startMm.y, x2: w.endMm.x, y2: w.endMm.y, kind: "wall" });
  }

  // Wall snap: horizontal walls.
  const bestY = bestSnap(
    plan.walls.flatMap((w: RoomWall) =>
      Math.abs(w.startMm.y - w.endMm.y) >= 1
        ? []
        : [
            { feature: rawY - hh, target: w.startMm.y, delta: hh, extra: w },
            { feature: rawY + hh, target: w.startMm.y, delta: -hh, extra: w },
          ],
    ),
    wallThresholdMm,
  );
  if (bestY) {
    yMm = Math.round(bestY.pos);
    const w = bestY.extra;
    guides.push({ x1: w.startMm.x, y1: w.startMm.y, x2: w.endMm.x, y2: w.endMm.y, kind: "wall" });
  }

  // Item-to-item alignment, only for axes not wall-snapped.
  for (const other of plan.furniture) {
    if (other.instanceId === item.instanceId) continue;
    const { hw: ohw, hh: ohh } = halfExtents(other);
    const extra = { other, ohw, ohh };

    if (xMm === undefined) {
      const hit = bestSnap(
        alignCandidates(rawX, hw, other.xMm, ohw, extra),
        alignThresholdMm,
      );
      if (hit) {
        xMm = Math.round(hit.pos);
        guides.push({
          x1: xMm,
          y1: Math.min(Math.round(rawY) - Math.round(hh), other.yMm - Math.round(ohh)),
          x2: xMm,
          y2: Math.max(Math.round(rawY) + Math.round(hh), other.yMm + Math.round(ohh)),
          kind: "align",
        });
      }
    }

    if (yMm === undefined) {
      const hit = bestSnap(
        alignCandidates(rawY, hh, other.yMm, ohh, extra),
        alignThresholdMm,
      );
      if (hit) {
        yMm = Math.round(hit.pos);
        guides.push({
          x1: Math.min(Math.round(rawX) - Math.round(hw), other.xMm - Math.round(ohw)),
          y1: yMm,
          x2: Math.max(Math.round(rawX) + Math.round(hw), other.xMm + Math.round(ohw)),
          y2: yMm,
          kind: "align",
        });
      }
    }
  }

  // Grid fallback for any axis not snapped.
  if (xMm === undefined) xMm = gridMm > 0 ? Math.round(rawX / gridMm) * gridMm : Math.round(rawX);
  if (yMm === undefined) yMm = gridMm > 0 ? Math.round(rawY / gridMm) * gridMm : Math.round(rawY);

  return { xMm, yMm, guides };
}
