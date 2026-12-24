import { furnitureCorners } from "@/engine/geometry";
import type { PlacedFurniture, RoomPlan } from "@/types/room";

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
  let best: { dist: number; xMm: number; guide: SnapGuide } | undefined;
  for (const w of plan.walls) {
    if (Math.abs(w.startMm.x - w.endMm.x) >= 1) continue;
    const wallX = w.startMm.x;
    for (const [edge, candidate] of [
      [rawX - hw, wallX + hw],
      [rawX + hw, wallX - hw],
    ] as const) {
      const dist = Math.abs(edge - wallX);
      if (dist <= wallThresholdMm && (!best || dist < best.dist)) {
        best = {
          dist,
          xMm: candidate,
          guide: { x1: w.startMm.x, y1: w.startMm.y, x2: w.endMm.x, y2: w.endMm.y, kind: "wall" },
        };
      }
    }
  }
  if (best) {
    xMm = Math.round(best.xMm);
    guides.push(best.guide);
  }

  // Wall snap: horizontal walls.
  let bestY: { dist: number; yMm: number; guide: SnapGuide } | undefined;
  for (const w of plan.walls) {
    if (Math.abs(w.startMm.y - w.endMm.y) >= 1) continue;
    const wallY = w.startMm.y;
    for (const [edge, candidate] of [
      [rawY - hh, wallY + hh],
      [rawY + hh, wallY - hh],
    ] as const) {
      const dist = Math.abs(edge - wallY);
      if (dist <= wallThresholdMm && (!bestY || dist < bestY.dist)) {
        bestY = {
          dist,
          yMm: candidate,
          guide: { x1: w.startMm.x, y1: w.startMm.y, x2: w.endMm.x, y2: w.endMm.y, kind: "wall" },
        };
      }
    }
  }
  if (bestY) {
    yMm = Math.round(bestY.yMm);
    guides.push(bestY.guide);
  }

  // Item-to-item alignment, only for axes not wall-snapped.
  for (const other of plan.furniture) {
    if (other.instanceId === item.instanceId) continue;
    const { hw: ohw, hh: ohh } = halfExtents(other);

    if (xMm === undefined) {
      const targets = [other.xMm, other.xMm - ohw, other.xMm + ohw];
      const features: Array<[number, (target: number) => number]> = [
        [rawX, (t) => t],
        [rawX - hw, (t) => t + hw],
        [rawX + hw, (t) => t - hw],
      ];
      let hit: { dist: number; xMm: number } | undefined;
      for (const target of targets) {
        for (const [feature, toCenter] of features) {
          const dist = Math.abs(feature - target);
          if (dist <= alignThresholdMm && (!hit || dist < hit.dist)) {
            hit = { dist, xMm: toCenter(target) };
          }
        }
      }
      if (hit) {
        xMm = Math.round(hit.xMm);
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
      const targets = [other.yMm, other.yMm - ohh, other.yMm + ohh];
      const features: Array<[number, (target: number) => number]> = [
        [rawY, (t) => t],
        [rawY - hh, (t) => t + hh],
        [rawY + hh, (t) => t - hh],
      ];
      let hit: { dist: number; yMm: number } | undefined;
      for (const target of targets) {
        for (const [feature, toCenter] of features) {
          const dist = Math.abs(feature - target);
          if (dist <= alignThresholdMm && (!hit || dist < hit.dist)) {
            hit = { dist, yMm: toCenter(target) };
          }
        }
      }
      if (hit) {
        yMm = Math.round(hit.yMm);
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
