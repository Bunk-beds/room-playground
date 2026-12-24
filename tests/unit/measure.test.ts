import { describe, expect, it } from "vitest";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { PlacedFurniture, RoomPlan } from "@/types/room";
import { floorCoverage, nearestObstacleGap, nearestWallGap, roomAreaMm2, segSegClosest } from "@/engine/measure";

function item(over: Partial<PlacedFurniture> = {}): PlacedFurniture {
  return {
    instanceId: "f1",
    catalogId: null,
    label: "Test item",
    category: "table",
    layer: "obstacle",
    xMm: 2000,
    yMm: 1500,
    widthMm: 800,
    depthMm: 800,
    rotationDeg: 0,
    frontClearanceMm: 0,
    ...over,
  };
}

describe("segSegClosest", () => {
  it("measures perpendicular distance between parallel segments", () => {
    const m = segSegClosest({ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 0, y: 300 }, { x: 1000, y: 300 });
    expect(m.dist).toBeCloseTo(300);
  });

  it("returns zero distance for crossing segments", () => {
    const m = segSegClosest({ x: -100, y: 0 }, { x: 100, y: 0 }, { x: 0, y: -100 }, { x: 0, y: 100 });
    expect(m.dist).toBe(0);
  });

  it("projects an endpoint onto a segment when closest at the endpoint", () => {
    const m = segSegClosest({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 500, y: 400 }, { x: 500, y: 500 });
    expect(m.dist).toBeCloseTo(Math.hypot(400, 400));
  });
});

describe("roomAreaMm2 / floorCoverage", () => {
  it("computes the rectangle room area", () => {
    expect(roomAreaMm2(createRectangleRoom())).toBe(4000 * 3000);
  });

  it("computes coverage as furniture footprint over room area", () => {
    const plan = createRectangleRoom();
    plan.furniture = [item({ widthMm: 1500, depthMm: 2000 })];
    expect(floorCoverage(plan)).toBeCloseTo((1500 * 2000) / (4000 * 3000));
  });

  it("clamps coverage at 1 for an overfilled room", () => {
    const plan = createRectangleRoom();
    plan.furniture = [item({ widthMm: 4000, depthMm: 3000 }), item({ instanceId: "f2", widthMm: 4000, depthMm: 3000 })];
    expect(floorCoverage(plan)).toBe(1);
  });
});

describe("nearestWallGap", () => {
  it("is zero when the item touches a wall", () => {
    const plan = createRectangleRoom();
    // item centred so its top edge (y = 1500 - 400) sits exactly on the top wall? use bottom wall
    const touching = item({ yMm: 3000 - 400 }); // bottom edge at y=3000
    expect(nearestWallGap(plan, touching)!.distanceMm).toBeCloseTo(0);
  });

  it("measures to the closest wall with contact points", () => {
    const plan = createRectangleRoom();
    const mid = item({ xMm: 2000, yMm: 1500 }); // 800 square in the middle
    const gap = nearestWallGap(plan, mid)!;
    // closest walls are 1100mm away on two axes; min distance = 1500-400-0? top wall y=0: 1500-400=1100; left x=0: 2000-400=1600
    expect(gap.distanceMm).toBeCloseTo(1100);
    expect(gap.to.y).toBeCloseTo(0);
    expect(gap.from.y).toBeCloseTo(1100);
  });
});

describe("nearestObstacleGap", () => {
  it("measures edge-to-edge distance between two items", () => {
    const plan = createRectangleRoom();
    const a = item({ xMm: 1000, yMm: 1500, widthMm: 800, depthMm: 800 });
    const b = item({ instanceId: "f2", xMm: 2200, yMm: 1500, widthMm: 800, depthMm: 800 });
    plan.furniture = [a, b];
    const gap = nearestObstacleGap(plan, a)!;
    expect(gap.distanceMm).toBeCloseTo(400); // 2200-400 - (1000+400)
    expect(gap.targetId).toBe("f2");
  });

  it("ignores rugs and itself", () => {
    const plan = createRectangleRoom();
    const a = item({ xMm: 1000, yMm: 1500 });
    plan.furniture = [a, item({ instanceId: "f2", layer: "floor", category: "rug", xMm: 1100, yMm: 1500 })];
    expect(nearestObstacleGap(plan, a)).toBeNull();
  });
});

describe("plan shape sanity", () => {
  it("createRectangleRoom yields four walls", () => {
    const plan: RoomPlan = createRectangleRoom();
    expect(plan.walls).toHaveLength(4);
  });
});