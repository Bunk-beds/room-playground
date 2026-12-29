import { describe, expect, it } from "vitest";
import { validateRoomPolygon } from "@/engine/geometry";
import {
  createAlcoveRoom,
  createBayWindowRoom,
  createLShapeRoom,
  createOpenPlanRoom,
  createRectangleRoom,
  createStudioRoom,
} from "@/engine/roomPresets";

const builders = {
  rectangle: createRectangleRoom,
  lShape: createLShapeRoom,
  alcove: createAlcoveRoom,
  bayWindow: createBayWindowRoom,
  openPlan: createOpenPlanRoom,
  studio: createStudioRoom,
};

describe("room presets", () => {
  for (const [name, build] of Object.entries(builders)) {
    it(`${name} produces a valid closed polygon with a primary door and window`, () => {
      const plan = build();
      expect(validateRoomPolygon(plan.walls).ok).toBe(true);
      expect(plan.walls.length).toBeGreaterThanOrEqual(3);
      expect(plan.walls.length).toBeLessThanOrEqual(32);
      const doors = plan.architecturalElements.filter((e) => e.type === "door");
      expect(doors.some((d) => d.isPrimaryEntry === true)).toBe(true);
      expect(plan.architecturalElements.some((e) => e.type === "window")).toBe(true);
      expect(plan.furniture).toEqual([]);
      expect(plan.schemaVersion).toBe(1);
    });
  }

  it("open plan has a pass-through opening and a 27 m² rectangle", () => {
    const plan = createOpenPlanRoom();
    expect(plan.architecturalElements.some((e) => e.type === "door" && e.doorType === "opening")).toBe(true);
    const xs = plan.walls.flatMap((w) => [w.startMm.x, w.endMm.x]);
    const ys = plan.walls.flatMap((w) => [w.startMm.y, w.endMm.y]);
    expect((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))).toBe(27_000_000);
  });

  it("L-shape, alcove and bay window are non-rectangular", () => {
    expect(createLShapeRoom().walls.length).toBeGreaterThan(4);
    expect(createAlcoveRoom().walls.length).toBeGreaterThan(4);
    expect(createBayWindowRoom().walls.length).toBeGreaterThan(4);
  });
});