import { describe, expect, it } from "vitest";
import type { PlacedFurniture } from "@/types/room";
import { createRectangleRoom } from "@/engine/roomPresets";
import { furnitureCorners } from "@/engine/geometry";
import {
  descentUnit,
  floorDropMm,
  floorSlopeOf,
  roomCentroidMm,
  silhouetteCorners,
  slopeOverhangMm,
  slopeRad,
} from "@/engine/slope";

const flat = { floorSlopeDeg: 0, floorSlopeAxis: "x" as const };
const tiltedX = { floorSlopeDeg: 10, floorSlopeAxis: "x" as const };
const tiltedY = { floorSlopeDeg: 10, floorSlopeAxis: "y" as const };
const s = (10 * Math.PI) / 180;

function item(over: Partial<PlacedFurniture> = {}): PlacedFurniture {
  return {
    instanceId: "f1",
    catalogId: null,
    label: "Wardrobe",
    category: "wardrobe",
    layer: "obstacle",
    xMm: 2000,
    yMm: 1500,
    widthMm: 1600,
    depthMm: 600,
    heightMm: 2000,
    rotationDeg: 0,
    frontClearanceMm: 0,
    ...over,
  };
}

describe("slopeRad / descentUnit / floorSlopeOf", () => {
  it("converts degrees to radians", () => {
    expect(slopeRad(flat)).toBe(0);
    expect(slopeRad(tiltedX)).toBeCloseTo(s, 12);
  });

  it("maps the descent axis to a unit plan vector", () => {
    expect(descentUnit(tiltedX)).toEqual({ x: 1, y: 0 });
    expect(descentUnit(tiltedY)).toEqual({ x: 0, y: 1 });
  });

  it("bundles rad and descent for UI consumers", () => {
    expect(floorSlopeOf(tiltedY)).toEqual({ rad: s, ux: 0, uy: 1 });
    expect(floorSlopeOf(flat)).toEqual({ rad: 0, ux: 1, uy: 0 });
  });
});

describe("roomCentroidMm", () => {
  it("is the mean of the wall start vertices", () => {
    // 4000 x 3000 rectangle starting at (0,0)
    expect(roomCentroidMm(createRectangleRoom())).toEqual({ x: 2000, y: 1500 });
  });
});

describe("floorDropMm", () => {
  it("is positive downhill and negative uphill of the centroid", () => {
    const plan = createRectangleRoom();
    expect(floorDropMm(tiltedX, plan, { x: 3000, y: 1500 })).toBeCloseTo(Math.tan(s) * 1000, 9);
    expect(floorDropMm(tiltedX, plan, { x: 1000, y: 1500 })).toBeCloseTo(-Math.tan(s) * 1000, 9);
    expect(floorDropMm(tiltedY, plan, { x: 2000, y: 2500 })).toBeCloseTo(Math.tan(s) * 1000, 9);
  });

  it("ignores the non-descent axis and is 0 at a flat slope", () => {
    const plan = createRectangleRoom();
    expect(floorDropMm(tiltedX, plan, { x: 3000, y: 100 })).toBeCloseTo(Math.tan(s) * 1000, 9);
    expect(floorDropMm(flat, plan, { x: 3000, y: 100 })).toBe(0);
  });
});

describe("slopeOverhangMm", () => {
  it("equals height * sin(s) and is 0 at slope 0", () => {
    expect(slopeOverhangMm(item(), tiltedX)).toBeCloseTo(2000 * Math.sin(s), 9);
    expect(slopeOverhangMm(item(), flat)).toBe(0);
  });

  it("is 0 when the item has no height", () => {
    expect(slopeOverhangMm(item({ heightMm: undefined }), tiltedX)).toBe(0);
  });
});

describe("silhouetteCorners", () => {
  it("returns the base corners unchanged when the slope is 0", () => {
    const it0 = item();
    expect(silhouetteCorners(it0, createRectangleRoom(), flat)).toEqual(furnitureCorners(it0));
  });

  it("extends only the downhill edge, by the overhang, along the descent", () => {
    const plan = createRectangleRoom();
    const o = 2000 * Math.sin(s);
    // base corners at x 1200/2800, y 1200/1800; downhill edge is x = 2800
    const corners = silhouetteCorners(item(), plan, tiltedX);
    const downhill = corners.filter((c) => c.x > 2800);
    expect(downhill).toHaveLength(2);
    for (const c of downhill) expect(c.x).toBeCloseTo(2800 + o, 9);
    const uphill = corners.filter((c) => c.x <= 2800);
    expect(uphill).toHaveLength(2);
    for (const c of uphill) expect(c.x).toBeCloseTo(1200, 9);
  });

  it("follows the y axis when the descent is y", () => {
    const corners = silhouetteCorners(item(), createRectangleRoom(), tiltedY);
    const o = 2000 * Math.sin(s);
    expect(corners.filter((c) => c.y > 1800).every((c) => c.y === 1800 + o)).toBe(true);
    expect(corners.filter((c) => c.y <= 1800).every((c) => c.y === 1200)).toBe(true);
  });

  it("leaves flat categories (rug, mirror) on their base footprint", () => {
    const plan = createRectangleRoom();
    for (const category of ["rug", "mirror"] as const) {
      const rug = item({ category, heightMm: 5 });
      expect(silhouetteCorners(rug, plan, tiltedX)).toEqual(furnitureCorners(rug));
    }
  });
});