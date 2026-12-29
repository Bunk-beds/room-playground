import type { ArchitecturalElement, RoomPlan, RoomWall } from "@/types/room";

function wallsFromPoints(points: Array<{ x: number; y: number }>): RoomWall[] {
  return points.map((p, i) => {
    const q = points[(i + 1) % points.length]!;
    return { wallId: `w${i + 1}`, startMm: p, endMm: q };
  });
}

function basePlan(walls: RoomWall[], doorWallIndex: number, windowWallIndex: number): RoomPlan {
  const doorWall = walls[doorWallIndex]!;
  const windowWall = walls[windowWallIndex]!;
  const dLen = Math.hypot(doorWall.endMm.x - doorWall.startMm.x, doorWall.endMm.y - doorWall.startMm.y);
  const wLen = Math.hypot(windowWall.endMm.x - windowWall.startMm.x, windowWall.endMm.y - windowWall.startMm.y);
  const elements: ArchitecturalElement[] = [
    {
      id: "door-1",
      type: "door",
      wallId: doorWall.wallId,
      offsetMm: Math.round((dLen - 800) / 2),
      widthMm: 800,
      doorType: "hinged",
      isPrimaryEntry: true,
      swingDirection: "inward",
      hingeSide: "left",
    },
    {
      id: "window-1",
      type: "window",
      wallId: windowWall.wallId,
      offsetMm: Math.round((wLen - 1200) / 2),
      widthMm: 1200,
    },
  ];
  return {
    schemaVersion: 1,
    unitsDisplay: "cm",
    walls,
    architecturalElements: elements,
    furniture: [],
    context: { occupants: 1, roomType: "bedroom", style: "", notes: "" },
  };
}

export function createRectangleRoom(widthMm = 4000, depthMm = 3000): RoomPlan {
  const walls = wallsFromPoints([
    { x: 0, y: 0 },
    { x: widthMm, y: 0 },
    { x: widthMm, y: depthMm },
    { x: 0, y: depthMm },
  ]);
  return basePlan(walls, 2, 0);
}

export function createLShapeRoom(): RoomPlan {
  const walls = wallsFromPoints([
    { x: 0, y: 0 },
    { x: 5000, y: 0 },
    { x: 5000, y: 4000 },
    { x: 3000, y: 4000 },
    { x: 3000, y: 2000 },
    { x: 0, y: 2000 },
  ]);
  return basePlan(walls, 2, 0);
}

export function createAlcoveRoom(): RoomPlan {
  const walls = wallsFromPoints([
    { x: 0, y: 0 },
    { x: 4200, y: 0 },
    { x: 4200, y: 3200 },
    { x: 2900, y: 3200 },
    { x: 2900, y: 4000 },
    { x: 1300, y: 4000 },
    { x: 1300, y: 3200 },
    { x: 0, y: 3200 },
  ]);
  return basePlan(walls, 0, 4);
}

export function createBayWindowRoom(): RoomPlan {
  const walls = wallsFromPoints([
    { x: 0, y: 0 },
    { x: 4000, y: 0 },
    { x: 4000, y: 2600 },
    { x: 3400, y: 3400 },
    { x: 600, y: 3400 },
    { x: 0, y: 2600 },
  ]);
  return basePlan(walls, 0, 3);
}

export function createOpenPlanRoom(): RoomPlan {
  const w = 6000;
  const d = 4500;
  const walls = wallsFromPoints([
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: d },
    { x: 0, y: d },
  ]);
  const plan = basePlan(walls, 2, 0);
  // Pass-through opening on the right wall connects the two zones.
  plan.architecturalElements.push({
    id: "opening-1",
    type: "door",
    wallId: "w2",
    offsetMm: Math.round((d - 1400) / 2),
    widthMm: 1400,
    doorType: "opening",
  });
  return plan;
}

export function createStudioRoom(): RoomPlan {
  const walls = wallsFromPoints([
    { x: 0, y: 0 },
    { x: 4500, y: 0 },
    { x: 4500, y: 6000 },
    { x: 0, y: 6000 },
  ]);
  return basePlan(walls, 2, 0);
}

export const ROOM_PRESETS = {
  rectangle: createRectangleRoom,
  l_shape: createLShapeRoom,
  alcove: createAlcoveRoom,
  bay_window: createBayWindowRoom,
  open_plan: createOpenPlanRoom,
  studio: createStudioRoom,
} as const;

export type RoomPresetKey = keyof typeof ROOM_PRESETS;