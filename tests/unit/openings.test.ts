import { describe, expect, it } from "vitest";
import type { ArchitecturalElement } from "@/types/room";
import { doorSwingPolygon, pillarPolygon, pointInRoom, radiatorPolygon } from "@/engine/geometry";
import { createRectangleRoom } from "@/engine/roomPresets";

/** Fresh rectangle plan (4000×3000) with its preset door mutated. */
function planWithDoor(over: Partial<ArchitecturalElement>) {
  const plan = createRectangleRoom();
  const door = plan.architecturalElements.find((e) => e.type === "door")!;
  Object.assign(door, over);
  return { plan, door };
}

function planWithElement(el: ArchitecturalElement) {
  const plan = createRectangleRoom();
  plan.architecturalElements.push(el);
  return { plan, el };
}

describe("doorSwingPolygon", () => {
  it("returns a quarter-circle arc from the hinge corner for an inward hinged door", () => {
    const { plan, door } = planWithDoor({});
    // Preset: door on w3 (4000,3000)->(0,3000), offset 1600, width 800, hinge "left"
    // => hinge corner is span.start = (2400, 3000); arc sweeps to (2400, 2200).
    const swing = doorSwingPolygon(plan, door)!;
    expect(swing).not.toBeNull();
    expect(swing.length).toBeGreaterThan(5);
    expect(swing[0]).toEqual({ x: 2400, y: 3000 });
    expect(swing[swing.length - 1]).toEqual({ x: 2400, y: 2200 });
    for (const p of swing.slice(1)) {
      expect(Math.hypot(p.x - 2400, p.y - 3000)).toBeCloseTo(800);
      expect(pointInRoom(plan, p)).toBe(true);
    }
  });

  it("hinges on the other corner when hingeSide is right", () => {
    const { plan, door } = planWithDoor({ hingeSide: "right" });
    const swing = doorSwingPolygon(plan, door)!;
    expect(swing[0]).toEqual({ x: 1600, y: 3000 });
    expect(swing[swing.length - 1]).toEqual({ x: 1600, y: 2200 });
  });

  it("is null for sliding doors", () => {
    const { plan, door } = planWithDoor({ doorType: "sliding" });
    expect(doorSwingPolygon(plan, door)).toBeNull();
  });

  it("is null for opening doors", () => {
    const { plan, door } = planWithDoor({ doorType: "opening" });
    expect(doorSwingPolygon(plan, door)).toBeNull();
  });

  it("is null for outward swing", () => {
    const { plan, door } = planWithDoor({ swingDirection: "outward" });
    expect(doorSwingPolygon(plan, door)).toBeNull();
  });

  it("is null for an unknown wallId", () => {
    const { plan, door } = planWithDoor({ wallId: "nope" });
    expect(doorSwingPolygon(plan, door)).toBeNull();
  });

  it("is null for non-door elements", () => {
    const plan = createRectangleRoom();
    const window = plan.architecturalElements.find((e) => e.type === "window")!;
    expect(doorSwingPolygon(plan, window)).toBeNull();
  });
});

describe("radiatorPolygon", () => {
  const radiator: ArchitecturalElement = {
    id: "rad1",
    type: "radiator",
    wallId: "w2", // right wall (4000,0)->(4000,3000)
    offsetMm: 1000,
    widthMm: 800,
    depthMm: 200,
  };

  it("is null for non-radiator elements", () => {
    const plan = createRectangleRoom();
    for (const el of plan.architecturalElements) {
      expect(radiatorPolygon(plan, el)).toBeNull();
    }
  });

  it("returns a 4-point polygon protruding inward from the right wall", () => {
    const { plan, el } = planWithElement(radiator);
    const poly = radiatorPolygon(plan, el)!;
    expect(poly).toHaveLength(4);
    expect(Math.min(...poly.map((p) => p.x))).toBe(3800);
    expect(Math.max(...poly.map((p) => p.x))).toBe(4000);
    expect(Math.min(...poly.map((p) => p.y))).toBe(1000);
    expect(Math.max(...poly.map((p) => p.y))).toBe(1800);
  });

  it("protrudes inward from the top wall too", () => {
    const { plan, el } = planWithElement({ ...radiator, wallId: "w1" });
    const poly = radiatorPolygon(plan, el)!;
    expect(poly).toHaveLength(4);
    expect(Math.min(...poly.map((p) => p.y))).toBe(0);
    expect(Math.max(...poly.map((p) => p.y))).toBe(200);
    expect(Math.min(...poly.map((p) => p.x))).toBe(1000);
    expect(Math.max(...poly.map((p) => p.x))).toBe(1800);
  });

  it("is null for an unknown wallId", () => {
    const { plan, el } = planWithElement({ ...radiator, wallId: "nope" });
    expect(radiatorPolygon(plan, el)).toBeNull();
  });
});

describe("pillarPolygon", () => {
  const pillar: ArchitecturalElement = {
    id: "pil1",
    type: "pillar",
    xMm: 2000,
    yMm: 1500,
    widthMm: 400,
    depthMm: 400,
  };

  it("is null for non-pillar elements", () => {
    const plan = createRectangleRoom();
    for (const el of plan.architecturalElements) {
      expect(pillarPolygon(el)).toBeNull();
    }
  });

  it("is null when xMm is missing", () => {
    const noX = { ...pillar, xMm: undefined };
    expect(pillarPolygon(noX)).toBeNull();
  });

  it("is null when yMm is missing", () => {
    const noY = { ...pillar, yMm: undefined };
    expect(pillarPolygon(noY)).toBeNull();
  });

  it("returns a 4-point square around the pillar position", () => {
    const poly = pillarPolygon(pillar)!;
    expect(poly).toHaveLength(4);
    expect(Math.min(...poly.map((p) => p.x))).toBe(1800);
    expect(Math.max(...poly.map((p) => p.x))).toBe(2200);
    expect(Math.min(...poly.map((p) => p.y))).toBe(1300);
    expect(Math.max(...poly.map((p) => p.y))).toBe(1700);
  });

  it("defaults depth to width when depthMm is omitted", () => {
    const noDepth = { ...pillar, depthMm: undefined };
    const poly = pillarPolygon(noDepth)!;
    expect(poly).toHaveLength(4);
    expect(Math.max(...poly.map((p) => p.y)) - Math.min(...poly.map((p) => p.y))).toBe(400);
  });
});
