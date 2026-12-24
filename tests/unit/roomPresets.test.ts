import { describe, expect, it } from "vitest";
import { validateRoomPolygon } from "@/engine/geometry";
import {
  createAlcoveRoom,
  createBayWindowRoom,
  createLShapeRoom,
  createRectangleRoom,
} from "@/engine/roomPresets";

const builders = {
  rectangle: createRectangleRoom,
  lShape: createLShapeRoom,
  alcove: createAlcoveRoom,
  bayWindow: createBayWindowRoom,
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

  it("L-shape, alcove and bay window are non-rectangular", () => {
    expect(createLShapeRoom().walls.length).toBeGreaterThan(4);
    expect(createAlcoveRoom().walls.length).toBeGreaterThan(4);
    expect(createBayWindowRoom().walls.length).toBeGreaterThan(4);
  });
});