import { describe, expect, it } from "vitest";
import type { PlacedFurniture, RoomWall } from "@/types/room";
import {
  clearanceCorners,
  detectCollisions,
  doorSwingPolygon,
  furnitureCorners,
  minGapMm,
  pillarPolygon,
  pointInRoom,
  polygonsOverlap,
  radiatorPolygon,
  segmentIntersectsPolygon,
  validateRoomPolygon,
} from "@/engine/geometry";
import { createRectangleRoom } from "@/engine/roomPresets";

function item(over: Partial<PlacedFurniture> = {}): PlacedFurniture {
  return {
    instanceId: "f1",
    catalogId: null,
    label: "Test item",
    category: "desk",
    layer: "obstacle",
    xMm: 2000,
    yMm: 1500,
    widthMm: 1200,
    depthMm: 600,
    rotationDeg: 0,
    frontClearanceMm: 0,
    ...over,
  };
}

describe("furnitureCorners", () => {
  it("builds an axis-aligned rectangle at rotation 0", () => {
    const corners = furnitureCorners(item({ xMm: 1000, yMm: 1000, widthMm: 800, depthMm: 400 }));
    expect(corners).toEqual([
      { x: 600, y: 800 },
      { x: 1400, y: 800 },
      { x: 1400, y: 1200 },
      { x: 600, y: 1200 },
    ]);
  });

  it("swaps width and depth on the world axes at rotation 90", () => {
    const corners = furnitureCorners(item({ xMm: 1000, yMm: 1000, widthMm: 800, depthMm: 400, rotationDeg: 90 }));
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBe(400);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(800);
  });
});

describe("clearanceCorners", () => {
  it("extends from the semantic front edge (local +y)", () => {
    const clear = clearanceCorners(item({ xMm: 1000, yMm: 1000, depthMm: 400, frontClearanceMm: 300 }));
    expect(clear).not.toBeNull();
    expect(Math.min(...clear!.map((c) => c.y))).toBe(1200); // depth/2 past center
    expect(Math.max(...clear!.map((c) => c.y))).toBe(1500);
  });

  it("is null without clearance", () => {
    expect(clearanceCorners(item({ frontClearanceMm: 0 }))).toBeNull();
  });
});

describe("validateRoomPolygon", () => {
  it("accepts the rectangle preset", () => {
    expect(validateRoomPolygon(createRectangleRoom().walls).ok).toBe(true);
  });

  it("rejects a broken chain", () => {
    const walls: RoomWall[] = [
      { wallId: "a", startMm: { x: 0, y: 0 }, endMm: { x: 1000, y: 0 } },
      { wallId: "b", startMm: { x: 5000, y: 0 }, endMm: { x: 5000, y: 1000 } },
      { wallId: "c", startMm: { x: 0, y: 1000 }, endMm: { x: 0, y: 0 } },
    ];
    expect(validateRoomPolygon(walls).ok).toBe(false);
  });

  it("rejects a self-crossing bowtie", () => {
    const walls: RoomWall[] = [
      { wallId: "a", startMm: { x: 0, y: 0 }, endMm: { x: 2000, y: 2000 } },
      { wallId: "b", startMm: { x: 2000, y: 2000 }, endMm: { x: 0, y: 2000 } },
      { wallId: "c", startMm: { x: 0, y: 2000 }, endMm: { x: 2000, y: 0 } },
      { wallId: "d", startMm: { x: 2000, y: 0 }, endMm: { x: 0, y: 0 } },
    ];
    expect(validateRoomPolygon(walls).ok).toBe(false);
  });

  it("rejects too-short walls", () => {
    const walls: RoomWall[] = [
      { wallId: "a", startMm: { x: 0, y: 0 }, endMm: { x: 100, y: 0 } },
      { wallId: "b", startMm: { x: 100, y: 0 }, endMm: { x: 2000, y: 0 } },
      { wallId: "c", startMm: { x: 2000, y: 0 }, endMm: { x: 0, y: 0 } },
    ];
    expect(validateRoomPolygon(walls).ok).toBe(false);
  });
});

describe("polygonsOverlap", () => {
  const a = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];
  it("detects real overlap", () => {
    const b = [
      { x: 50, y: 50 },
      { x: 150, y: 50 },
      { x: 150, y: 150 },
      { x: 50, y: 150 },
    ];
    expect(polygonsOverlap(a, b)).toBe(true);
  });
  it("treats edge touching as no overlap", () => {
    const b = [
      { x: 100, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 100 },
      { x: 100, y: 100 },
    ];
    expect(polygonsOverlap(a, b)).toBe(false);
  });
  it("detects separation", () => {
    const b = [
      { x: 300, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 100 },
      { x: 300, y: 100 },
    ];
    expect(polygonsOverlap(a, b)).toBe(false);
  });
});

describe("minGapMm", () => {
  it("measures edge-to-edge distance", () => {
    const a = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const b = [
      { x: 400, y: 0 },
      { x: 500, y: 0 },
      { x: 500, y: 100 },
      { x: 400, y: 100 },
    ];
    expect(minGapMm(a, b)).toBe(300);
  });
});

describe("segmentIntersectsPolygon", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ];
  it("detects a crossing ray", () => {
    expect(segmentIntersectsPolygon({ x: -50, y: 50 }, { x: 150, y: 50 }, square)).toBe(true);
  });
  it("passes a miss", () => {
    expect(segmentIntersectsPolygon({ x: -50, y: 200 }, { x: 150, y: 200 }, square)).toBe(false);
  });
});

describe("doorSwingPolygon", () => {
  it("produces an inward quarter-circle on the door wall", () => {
    const plan = createRectangleRoom(); // door on wall w3 (bottom, y=3000), offset 1600, width 800, hinge left
    const door = plan.architecturalElements.find((e) => e.type === "door")!;
    const swing = doorSwingPolygon(plan, door)!;
    expect(swing.length).toBeGreaterThan(5);
    // every sampled point stays inside the room
    for (const p of swing) {
      expect(pointInRoom(plan, p)).toBe(true);
    }
    // the arc swings upward (into the room), away from the bottom wall
    expect(Math.max(...swing.map((p) => p.y))).toBeLessThanOrEqual(3000);
    expect(Math.min(...swing.map((p) => p.y))).toBeLessThan(2400);
  });
});

describe("detectCollisions", () => {
  it("flags furniture outside the room", () => {
    const plan = createRectangleRoom();
    plan.furniture = [item({ xMm: 5000, yMm: 1500 })];
    const collisions = detectCollisions(plan);
    expect(collisions.some((c) => c.kind === "outside-room" && c.itemId === "f1")).toBe(true);
  });

  it("flags overlapping obstacles", () => {
    const plan = createRectangleRoom();
    plan.furniture = [
      item({ instanceId: "a", xMm: 1000, yMm: 1000 }),
      item({ instanceId: "b", xMm: 1500, yMm: 1000 }),
    ];
    const collisions = detectCollisions(plan);
    expect(collisions.some((c) => c.kind === "overlap" && c.withId === "b")).toBe(true);
  });

  it("flags furniture inside a door swing", () => {
    const plan = createRectangleRoom();
    // door swing occupies the quarter circle around hinge (1600, 3000)
    plan.furniture = [item({ instanceId: "desk1", xMm: 2200, yMm: 2600, widthMm: 1200, depthMm: 600 })];
    const collisions = detectCollisions(plan);
    expect(collisions.some((c) => c.kind === "door-swing")).toBe(true);
  });

  it("is clean for a properly placed item", () => {
    const plan = createRectangleRoom();
    plan.furniture = [item({ instanceId: "desk1", xMm: 800, yMm: 500 })];
    expect(detectCollisions(plan)).toEqual([]);
  });
});

describe("radiatorPolygon", () => {
  const radiator = {
    id: "rad1",
    type: "radiator" as const,
    wallId: "w2", // right wall (4000,0)->(4000,3000)
    offsetMm: 1000,
    widthMm: 800,
    depthMm: 200,
  };

  it("protrudes into the room from the wall", () => {
    const plan = createRectangleRoom();
    const poly = radiatorPolygon(plan, radiator)!;
    expect(poly).not.toBeNull();
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    expect(Math.min(...xs)).toBe(3800);
    expect(Math.max(...xs)).toBe(4000);
    expect(Math.min(...ys)).toBe(1000);
    expect(Math.max(...ys)).toBe(1800);
  });

  it("is null for zero protrusion or an unknown wall", () => {
    const plan = createRectangleRoom();
    expect(radiatorPolygon(plan, { ...radiator, depthMm: 0 })).toBeNull();
    expect(radiatorPolygon(plan, { ...radiator, wallId: "nope" })).toBeNull();
  });
});

describe("pillarPolygon", () => {
  it("builds a rectangle at the given point", () => {
    const poly = pillarPolygon({
      id: "pil1",
      type: "pillar",
      xMm: 2000,
      yMm: 1500,
      widthMm: 400,
      depthMm: 400,
    })!;
    expect(poly).not.toBeNull();
    const xs = poly.map((p) => p.x);
    const ys = poly.map((p) => p.y);
    expect(Math.min(...xs)).toBe(1800);
    expect(Math.max(...xs)).toBe(2200);
    expect(Math.min(...ys)).toBe(1300);
    expect(Math.max(...ys)).toBe(1700);
  });

  it("is null without coordinates", () => {
    expect(pillarPolygon({ id: "pil1", type: "pillar", widthMm: 400, depthMm: 400 })).toBeNull();
  });
});