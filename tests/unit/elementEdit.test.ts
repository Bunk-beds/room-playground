import { describe, expect, it } from "vitest";
import {
  clampFurnitureDim,
  clampWallOffset,
  normalizeDeg,
  resizeAlongWall,
  snapAngleDeg,
} from "@/engine/elementEdit";

describe("clampWallOffset", () => {
  it("keeps an offset that fits", () => {
    expect(clampWallOffset(500, 900, 3000)).toBe(500);
  });
  it("clamps below zero", () => {
    expect(clampWallOffset(-100, 900, 3000)).toBe(0);
  });
  it("clamps to wall length minus width", () => {
    expect(clampWallOffset(2800, 900, 3000)).toBe(2100);
  });
  it("collapses to zero when the element is wider than the wall", () => {
    expect(clampWallOffset(100, 4000, 3000)).toBe(0);
  });
});

describe("resizeAlongWall", () => {
  it("drags the start end, fixed end stays", () => {
    // offset 1000, width 900 on a 3000 wall; drag start to 400
    expect(resizeAlongWall(1000, 900, 3000, "start", 400)).toEqual({ offsetMm: 400, widthMm: 1500 });
  });
  it("drags the end end, fixed start stays", () => {
    expect(resizeAlongWall(1000, 900, 3000, "end", 2400)).toEqual({ offsetMm: 1000, widthMm: 1400 });
  });
  it("honours the minimum width on the start edge", () => {
    // fixed end at 1900; dragging start to 1850 must stop 100 short
    expect(resizeAlongWall(1000, 900, 3000, "start", 1850)).toEqual({ offsetMm: 1800, widthMm: 100 });
  });
  it("honours the minimum width on the end edge", () => {
    expect(resizeAlongWall(1000, 900, 3000, "end", 500)).toEqual({ offsetMm: 1000, widthMm: 100 });
  });
  it("never exceeds the wall", () => {
    expect(resizeAlongWall(0, 900, 3000, "end", 99999)).toEqual({ offsetMm: 0, widthMm: 3000 });
    expect(resizeAlongWall(1000, 900, 3000, "start", -50)).toEqual({ offsetMm: 0, widthMm: 1900 });
  });
});

describe("snapAngleDeg", () => {
  it("snaps near a multiple of 15", () => {
    expect(snapAngleDeg(88)).toBe(90);
    expect(snapAngleDeg(-2)).toBe(0);
    expect(snapAngleDeg(179)).toBe(180);
  });
  it("leaves free angles alone beyond the threshold", () => {
    expect(snapAngleDeg(80)).toBe(80);
    expect(snapAngleDeg(37)).toBe(37);
  });
  it("supports a custom step", () => {
    expect(snapAngleDeg(28, 30, 5)).toBe(30);
    expect(snapAngleDeg(63, 30, 5)).toBe(60);
    expect(snapAngleDeg(44, 30, 5)).toBe(44); // too far from 30 or 60
  });
});

describe("normalizeDeg", () => {
  it("maps to [0, 360)", () => {
    expect(normalizeDeg(-15)).toBe(345);
    expect(normalizeDeg(360)).toBe(0);
    expect(normalizeDeg(725)).toBe(5);
  });
});

describe("clampFurnitureDim", () => {
  it("clamps to the schema bounds and rounds", () => {
    expect(clampFurnitureDim(50)).toBe(100);
    expect(clampFurnitureDim(5000.4)).toBe(5000);
    expect(clampFurnitureDim(6000)).toBe(5000);
    expect(clampFurnitureDim(843)).toBe(843);
  });
});