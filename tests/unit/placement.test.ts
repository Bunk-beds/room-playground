import { describe, expect, it } from "vitest";
import { DESIGN_DEFAULTS, type PlacedFurniture } from "@/types/room";
import { createRectangleRoom } from "@/engine/roomPresets";
import { furnitureCorners, pointInRoom } from "@/engine/geometry";
import { clampPlacedFurniture, findFreeSpot, nearestWall, stopAtWall, wallGapMm } from "@/engine/placement";
import { makeItem } from "./helpers";

// 4000 x 3000 rectangle, walls start at (0,0).
const item = (over: Partial<PlacedFurniture> = {}) =>
  makeItem({ label: "Bed", category: "bed", widthMm: 1600, depthMm: 2000, ...over });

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

describe("nearestWall", () => {
  // Walls of createRectangleRoom: w1 top (y=0), w2 right (x=4000), w3 bottom (y=3000), w4 left (x=0).
  it("picks the closest of the 4 walls for items near each", () => {
    const plan = createRectangleRoom();
    expect(nearestWall(plan, item({ xMm: 2000, yMm: 100 }))?.wallId).toBe("w1");
    expect(nearestWall(plan, item({ xMm: 3900, yMm: 1500 }))?.wallId).toBe("w2");
    expect(nearestWall(plan, item({ xMm: 2000, yMm: 2900 }))?.wallId).toBe("w3");
    expect(nearestWall(plan, item({ xMm: 100, yMm: 1500 }))?.wallId).toBe("w4");
  });

  it("returns null for a plan with no walls", () => {
    const plan = { ...createRectangleRoom(), walls: [] };
    expect(nearestWall(plan, item())).toBeNull();
  });

  it("nearest wall + stopAtWall snaps flush at the skirting distance on all four sides", () => {
    const plan = createRectangleRoom();
    const snapped = (xMm: number, yMm: number) => {
      const placed = item({ xMm, yMm });
      return stopAtWall(placed, nearestWall(plan, placed)!);
    };
    // bed: 1600 wide x 2000 deep, skirting 15
    expect(snapped(2000, 100).yMm).toBe(1015); // top wall
    expect(snapped(3900, 1500).xMm).toBe(4000 - 815); // right wall
    expect(snapped(2000, 2900).yMm).toBe(3000 - 1015); // bottom wall
    expect(snapped(100, 1500).xMm).toBe(815); // left wall
  });
});

describe("slope-aware placement", () => {
  const tilted = { floorSlopeDeg: 10, floorSlopeAxis: "x" as const };
  const flatDesign = { floorSlopeDeg: 0, floorSlopeAxis: "x" as const };
  // 4000 x 3000 room, descent toward +x. Wardrobe: 1600 wide, 600 deep, 2000 tall.
  const wardrobe = (over: Partial<PlacedFurniture> = {}) =>
    item({ widthMm: 1600, depthMm: 600, heightMm: 2000, ...over });
  const overhang = 2000 * Math.sin((10 * Math.PI) / 180);

  it("pushes an item off a DOWNHILL wall by the top-edge overhang", () => {
    const plan = createRectangleRoom();
    const clamped = clampPlacedFurniture(wardrobe({ xMm: 3900, yMm: 1500 }), plan, 15, tilted);
    // silhouette max x (base edge + overhang) stops at the skirting face
    expect(clamped.xMm).toBeCloseTo(4000 - 15 - 800 - overhang, 0);
    const topEdge = clamped.xMm + 800 + overhang;
    expect(4000 - topEdge).toBeGreaterThanOrEqual(15 - 0.5);
    // the base itself is pushed further off the wall than flat placement
    expect(4000 - (clamped.xMm + 800)).toBeGreaterThan(15);
  });

  it("lets the base end flush against an UPHILL wall", () => {
    const plan = createRectangleRoom();
    const clamped = clampPlacedFurniture(wardrobe({ xMm: 100, yMm: 1500 }), plan, 15, tilted);
    // overhang points away from the left (uphill) wall, so base behavior is flat
    expect(clamped.xMm).toBe(815);
  });

  it("matches flat behavior with design undefined or slope 0", () => {
    const plan = createRectangleRoom();
    const bed = item({ xMm: 100, yMm: 1500 });
    const noDesign = clampPlacedFurniture(bed, plan, 15);
    expect(clampPlacedFurniture(bed, plan, 15, flatDesign)).toEqual(noDesign);
    expect(stopAtWall(bed, { wallId: "w1", startMm: { x: 0, y: 0 }, endMm: { x: 0, y: 3000 } }, 15, flatDesign))
      .toEqual(stopAtWall(bed, { wallId: "w1", startMm: { x: 0, y: 0 }, endMm: { x: 0, y: 3000 } }, 15));
  });

  it("stopAtWall measures the top edge on a downhill wall", () => {
    const rightWall = { wallId: "w3", startMm: { x: 4000, y: 0 }, endMm: { x: 4000, y: 3000 } };
    const res = stopAtWall(wardrobe({ xMm: 2000, yMm: 1500 }), rightWall, 15, tilted);
    expect(res.xMm).toBeCloseTo(4000 - 15 - 800 - overhang, 0);
  });

  it("stopAtWall keeps the base flush on an uphill wall (gap opens at the top)", () => {
    const leftWall = { wallId: "w1", startMm: { x: 0, y: 0 }, endMm: { x: 0, y: 3000 } };
    const res = stopAtWall(wardrobe({ xMm: 2000, yMm: 1500 }), leftWall, 15, tilted);
    expect(res.xMm).toBe(815);
  });
});

describe("findFreeSpot", () => {
  it("returns the centroid in an empty room with no door-swing conflict", () => {
    const plan = createRectangleRoom();
    plan.architecturalElements = []; // no door -> centroid is free
    const spot = findFreeSpot(plan, 960, 2070, "obstacle");
    expect(spot).toEqual({ xMm: 2000, yMm: 1500 });
  });

  it("does not overlap an existing item at the centroid (two beds)", () => {
    const plan = createRectangleRoom();
    const first = { ...item({ instanceId: "f1", widthMm: 960, depthMm: 2070, xMm: 2000, yMm: 1500 }) };
    plan.furniture = [first];
    const spot = findFreeSpot(plan, 960, 2070, "obstacle");
    expect(spot).not.toEqual({ xMm: 2000, yMm: 1500 });
    const corners = furnitureCorners({ ...first, xMm: spot.xMm, yMm: spot.yMm });
    expect(corners.every((c) => pointInRoom(plan, c))).toBe(true);
  });

  it("skips door-swing zones", () => {
    const plan = createRectangleRoom();
    // default preset has a door on the bottom wall centered on the centroid row
    const spot = findFreeSpot(plan, 960, 2070, "obstacle");
    expect(spot.yMm).not.toBe(1500);
  });

  it("finds an inside spot in a concave room whose vertex centroid is outside", () => {
    const plan = createRectangleRoom();
    // L-shape notch cut from the top-right: 4000x3000 minus 2000x1500
    plan.walls = [
      { wallId: "a", startMm: { x: 0, y: 0 }, endMm: { x: 4000, y: 0 } },
      { wallId: "b", startMm: { x: 4000, y: 0 }, endMm: { x: 4000, y: 1500 } },
      { wallId: "c", startMm: { x: 4000, y: 1500 }, endMm: { x: 2000, y: 1500 } },
      { wallId: "d", startMm: { x: 2000, y: 1500 }, endMm: { x: 2000, y: 3000 } },
      { wallId: "e", startMm: { x: 2000, y: 3000 }, endMm: { x: 0, y: 3000 } },
      { wallId: "f", startMm: { x: 0, y: 3000 }, endMm: { x: 0, y: 0 } },
    ];
    plan.architecturalElements = [];
    const spot = findFreeSpot(plan, 800, 800, "obstacle");
    expect(pointInRoom(plan, { x: spot.xMm, y: spot.yMm })).toBe(true);
  });
});

describe("wallGapMm", () => {
  const planWith = (skirtingMm: number) => ({
    ...createRectangleRoom(),
    design: { ...DESIGN_DEFAULTS, skirtingMm },
  });

  it("measures to the wall line when skirting is 0", () => {
    // bed (1600 x 2000) at x=1000: left edge sits 200mm from the left wall
    expect(wallGapMm(planWith(0), item({ xMm: 1000, yMm: 1500 }))).toBe(200);
  });

  it("subtracts the skirting from the wall gap", () => {
    expect(wallGapMm(planWith(15), item({ xMm: 1000, yMm: 1500 }))).toBe(185);
  });

  it("falls back to the default skirting when the plan has no design", () => {
    expect(wallGapMm(createRectangleRoom(), item({ xMm: 1000, yMm: 1500 }))).toBe(185);
  });

  it("accounts for rotation via the rotated footprint", () => {
    // 45° bed at (1500, 1500): nearest corner sits 1500 - (800+1000)/sqrt(2)
    // from the left and top walls alike
    const nearest = 1500 - 1800 / Math.SQRT2;
    expect(wallGapMm(planWith(15), item({ xMm: 1500, yMm: 1500, rotationDeg: 45 }))).toBeCloseTo(
      nearest - 15,
      6,
    );
  });

  it("is 0 when flush with the skirting face or pushed into it", () => {
    // clamped position: footprint edge exactly on the skirting face
    expect(wallGapMm(planWith(15), item({ xMm: 815, yMm: 1500 }))).toBe(0);
    // overlap with the skirting zone clamps to 0, never negative
    expect(wallGapMm(planWith(15), item({ xMm: 810, yMm: 1500 }))).toBe(0);
  });

  it("reports the smallest clearance for an item far from all walls", () => {
    // room centre: 500mm to the top/bottom walls, 1200mm to the side walls
    expect(wallGapMm(planWith(15), item({ xMm: 2000, yMm: 1500 }))).toBe(485);
  });
});
