import { describe, expect, it } from "vitest";
import { overlappingLabels } from "@/engine/collisionFeedback";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { RoomPlan } from "@/types/room";
import { makeItem as item } from "./helpers";

// Fresh plan per test: default rectangle room 4000x3000 with a hinged inward
// door centered on the bottom wall (swing arc roughly x 1600..2400,
// y 2200..3000) and a window on the top wall.
const makePlan = (): RoomPlan => createRectangleRoom();

describe("overlappingLabels", () => {
  it("reports the label of an obstacle item it overlaps", () => {
    const plan = makePlan();
    plan.furniture.push(item({ instanceId: "f2", label: "Wardrobe", xMm: 2000, yMm: 1500 }));
    const dragged = item({ instanceId: "f1", label: "Bed", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, dragged, 2000, 1500, 0)).toContain("Wardrobe");
  });

  it("returns an empty list at a clear spot", () => {
    const plan = makePlan();
    plan.furniture.push(item({ instanceId: "f2", label: "Wardrobe", xMm: 2000, yMm: 1500 }));
    const dragged = item({ instanceId: "f1", label: "Bed", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, dragged, 600, 600, 0)).toEqual([]);
  });

  it("never reports the dragged item itself", () => {
    const plan = makePlan();
    plan.furniture.push(item({ instanceId: "f2", label: "Wardrobe", xMm: 2000, yMm: 1500 }));
    // Bed already overlaps the wardrobe at its committed position; querying at
    // that same spot must not list the bed's own label.
    const dragged = item({ instanceId: "f1", label: "Bed", xMm: 2000, yMm: 1500 });
    expect(overlappingLabels(plan, dragged, 2000, 1500, 0)).toEqual(["Wardrobe"]);
  });

  it("reports the door-swing zone", () => {
    const plan = makePlan();
    const dragged = item({ instanceId: "f1", label: "Bed", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, dragged, 2000, 2600, 0)).toContain("door swing");
  });

  it("reports a radiator zone", () => {
    const plan = makePlan();
    plan.architecturalElements.push({
      id: "rad-1",
      type: "radiator",
      wallId: "w1", // top wall, y = 0
      offsetMm: 500,
      widthMm: 600,
      depthMm: 200,
    });
    const dragged = item({ instanceId: "f1", label: "Desk", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, dragged, 800, 100, 0)).toContain("radiator");
  });

  it("reports a pillar zone", () => {
    const plan = makePlan();
    plan.architecturalElements.push({
      id: "pil-1",
      type: "pillar",
      xMm: 3000,
      yMm: 800,
      widthMm: 400,
      depthMm: 400,
    });
    const dragged = item({ instanceId: "f1", label: "Desk", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, dragged, 3000, 800, 0)).toContain("pillar");
  });

  it("ignores floor-layer items (rugs may overlap furniture)", () => {
    const plan = makePlan();
    plan.furniture.push(item({ instanceId: "f2", label: "Wardrobe", xMm: 2000, yMm: 1500 }));
    const rug = item({ instanceId: "f1", label: "Rug", category: "rug", layer: "floor", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, rug, 2000, 1500, 0)).toEqual([]);
  });

  it("ignores zones that produce no polygon (outward door, depth-less radiator)", () => {
    const plan = makePlan();
    plan.architecturalElements.push(
      {
        id: "door-2",
        type: "door",
        wallId: "w1",
        offsetMm: 200,
        widthMm: 800,
        doorType: "hinged",
        swingDirection: "outward",
        hingeSide: "left",
      },
      { id: "rad-2", type: "radiator", wallId: "w1", offsetMm: 2600, widthMm: 600 },
    );
    const dragged = item({ instanceId: "f1", label: "Bed", xMm: 500, yMm: 500 });
    // Away from the entry door's swing arc, which the default plan does have.
    expect(overlappingLabels(plan, dragged, 3400, 500, 0)).toEqual([]);
  });

  it("uses the live position, not the committed one", () => {
    const plan = makePlan();
    plan.furniture.push(item({ instanceId: "f2", label: "Wardrobe", xMm: 2000, yMm: 1500 }));
    const dragged = item({ instanceId: "f1", label: "Bed", xMm: 500, yMm: 500 });
    expect(overlappingLabels(plan, dragged, 500, 500, 0)).toEqual([]);
    expect(overlappingLabels(plan, dragged, 2000, 1500, 0)).toContain("Wardrobe");
  });
});
