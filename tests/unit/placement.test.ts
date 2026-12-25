import { describe, expect, it } from "vitest";
import type { PlacedFurniture } from "@/types/room";
import { createRectangleRoom } from "@/engine/roomPresets";
import { furnitureCorners, pointInRoom } from "@/engine/geometry";
import { clampPlacedFurniture, stopAtWall } from "@/engine/placement";

// 4000 x 3000 rectangle, walls start at (0,0).
function item(over: Partial<PlacedFurniture> = {}): PlacedFurniture {
  return {
    instanceId: "f1",
    catalogId: null,
    label: "Bed",
    category: "bed",
    layer: "obstacle",
    xMm: 2000,
    yMm: 1500,
    widthMm: 1600,
    depthMm: 2000,
    rotationDeg: 0,
    frontClearanceMm: 0,
    ...over,
  };
}

describe("clampPlacedFurniture", () => {
  it("is a no-op when already inside with skirting margin", () => {
    const plan = createRectangleRoom();
    expect(clampPlacedFurniture(item({ xMm: 2000, yMm: 1500 }), plan)).toEqual({
      xMm: 2000,
      yMm: 1500,
      rotationDeg: 0,
    });
  });

  it("stops a bed dragged past the left wall at the skirting face", () => {
    const plan = createRectangleRoom();
    // half-width 800 + 15 skirting => center x = 815
    expect(clampPlacedFurniture(item({ xMm: 100, yMm: 1500 }), plan).xMm).toBe(815);
  });

  it("stops at the skirting face on all four walls", () => {
    const plan = createRectangleRoom();
    expect(clampPlacedFurniture(item({ xMm: 3900, yMm: 1500 }), plan).xMm).toBe(4000 - 815);
    expect(clampPlacedFurniture(item({ xMm: 2000, yMm: 100 }), plan).yMm).toBe(1000 + 15);
    expect(clampPlacedFurniture(item({ xMm: 2000, yMm: 2900 }), plan).yMm).toBe(3000 - 1015);
  });

  it("respects a custom skirtingMm", () => {
    const plan = createRectangleRoom();
    expect(clampPlacedFurniture(item({ xMm: 100, yMm: 1500 }), plan, 50).xMm).toBe(850);
    expect(clampPlacedFurniture(item({ xMm: 100, yMm: 1500 }), plan, 0).xMm).toBe(800);
  });

  it("clamps a 45°-rotated bed near a corner back inside", () => {
    const plan = createRectangleRoom();
    const rotated = item({ xMm: 200, yMm: 200, rotationDeg: 45 });
    const clamped = clampPlacedFurniture(rotated, plan);
    expect(clamped.rotationDeg).toBe(45);
    expect(clamped.xMm).toBeGreaterThan(rotated.xMm);
    expect(clamped.yMm).toBeGreaterThan(rotated.yMm);
    const corners = furnitureCorners({ ...rotated, xMm: clamped.xMm, yMm: clamped.yMm });
    for (const c of corners) expect(pointInRoom(plan, c)).toBe(true);
    // and it keeps the skirting margin from both walls it was pushed off
    expect(Math.min(...corners.map((c) => c.x))).toBeGreaterThanOrEqual(15 - 0.5);
    expect(Math.min(...corners.map((c) => c.y))).toBeGreaterThanOrEqual(15 - 0.5);
  });

  it("exempts rugs and mirrors", () => {
    const plan = createRectangleRoom();
    for (const category of ["rug", "mirror"] as const) {
      expect(clampPlacedFurniture(item({ xMm: 100, yMm: 100, category }), plan)).toEqual({
        xMm: 100,
        yMm: 100,
        rotationDeg: 0,
      });
    }
  });
});

describe("stopAtWall", () => {
  const leftWall = { wallId: "w1", startMm: { x: 0, y: 0 }, endMm: { x: 0, y: 3000 } };

  it("flushes the item's face to the skirting face", () => {
    // bed half-width 800, skirting 15 => center x = 815, regardless of start
    expect(stopAtWall(item({ xMm: 2000, yMm: 1500 }), leftWall).xMm).toBe(815);
    expect(stopAtWall(item({ xMm: 100, yMm: 1500 }), leftWall).xMm).toBe(815);
  });

  it("uses the item's side of the wall as the interior", () => {
    const topWall = { wallId: "w2", startMm: { x: 0, y: 0 }, endMm: { x: 4000, y: 0 } };
    // depth 2000 => half-depth 1000 + skirting 15
    expect(stopAtWall(item({ xMm: 2000, yMm: 2000 }), topWall).yMm).toBe(1015);
  });

  it("respects rotation: a 90°-rotated item stops on its depth axis", () => {
    const rotated = item({ xMm: 2000, yMm: 1500, rotationDeg: 90 });
    // rotated: world half-extent along x is depth/2 = 1000
    expect(stopAtWall(rotated, leftWall).xMm).toBe(1015);
  });

  it("respects a custom skirtingMm and exempts rugs/mirrors", () => {
    expect(stopAtWall(item({ xMm: 2000, yMm: 1500 }), leftWall, 50).xMm).toBe(850);
    for (const category of ["rug", "mirror"] as const) {
      expect(stopAtWall(item({ xMm: 2000, yMm: 1500, category }), leftWall)).toEqual({
        xMm: 2000,
        yMm: 1500,
        rotationDeg: 0,
      });
    }
  });
});
