import { describe, expect, it } from "vitest";
import { snapFurniturePosition } from "@/engine/snap";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { PlacedFurniture, RoomPlan } from "@/types/room";

function item(over: Partial<PlacedFurniture> = {}): PlacedFurniture {
  return {
    instanceId: "dragged",
    catalogId: null,
    label: "Test item",
    category: "desk",
    layer: "obstacle",
    xMm: 2000,
    yMm: 1500,
    widthMm: 1000,
    depthMm: 600,
    rotationDeg: 0,
    frontClearanceMm: 0,
    ...over,
  };
}

function planWith(furniture: PlacedFurniture[]): RoomPlan {
  const plan = createRectangleRoom(4000, 3000); // walls at x=0/4000, y=0/3000
  return { ...plan, furniture };
}

describe("snapFurniturePosition", () => {
  it("returns rounded raw coords with no guides when snap disabled", () => {
    const plan = planWith([]);
    const result = snapFurniturePosition(plan, item(), 123.6, 456.4, { snapEnabled: false });
    expect(result).toEqual({ xMm: 124, yMm: 456, guides: [] });
  });

  it("snaps flush to a wall and emits a wall guide", () => {
    const plan = planWith([]);
    // hw=500: left edge at 40, within 90mm of wall x=0 -> center 500.
    const result = snapFurniturePosition(plan, item(), 540, 1500);
    expect(result.xMm).toBe(500);
    expect(result.guides).toContainEqual(
      expect.objectContaining({ kind: "wall", x1: 0, x2: 0 }),
    );
    // y is in open space -> grid fallback.
    expect(result.yMm).toBe(1500);
  });

  it("snaps flush to a horizontal wall and emits a wall guide", () => {
    const plan = planWith([]);
    // hh=300: top edge at 30, within 90mm of wall y=0 -> center 300.
    const result = snapFurniturePosition(plan, item(), 2000, 330);
    expect(result.yMm).toBe(300);
    expect(result.guides).toContainEqual(
      expect.objectContaining({ kind: "wall", y1: 0, y2: 0 }),
    );
  });

  it("snaps to another item's center and emits an align guide", () => {
    const other = item({ instanceId: "other", xMm: 2000, yMm: 1500, widthMm: 800, depthMm: 400 });
    const plan = planWith([other]);
    // Dragged center 2030 is within 60mm of other's center 2000.
    // y=500 is far from other's y extents, so only x aligns.
    const result = snapFurniturePosition(plan, item(), 2030, 500);
    expect(result.xMm).toBe(2000);
    expect(result.guides).toContainEqual(expect.objectContaining({ kind: "align", x1: 2000, x2: 2000 }));
  });

  it("snaps an edge to another item's edge and emits an align guide", () => {
    const other = item({ instanceId: "other", xMm: 2000, yMm: 1500, widthMm: 800, depthMm: 400 });
    const plan = planWith([other]);
    // Dragged right edge (x+500) at 2640, within 60 of other's right edge 2400? No: use left edge.
    // Dragged left edge at 1560, within 60 of other's left edge 1600 -> center 2100.
    const result = snapFurniturePosition(plan, item(), 2060, 500);
    expect(result.xMm).toBe(2100);
    expect(result.guides).toContainEqual(expect.objectContaining({ kind: "align", x1: 2100, x2: 2100 }));
  });

  it("falls back to the 50mm grid in open space", () => {
    const plan = planWith([]);
    const result = snapFurniturePosition(plan, item(), 1234, 1860);
    expect(result).toEqual({ xMm: 1250, yMm: 1850, guides: [] });
  });

  it("prefers wall snap over alignment on the same axis", () => {
    const other = item({ instanceId: "other", xMm: 520, yMm: 1500, widthMm: 800, depthMm: 400 });
    const plan = planWith([other]);
    // Left edge at 40 -> wall snap to 500; center 540 also within 60 of other's center 520.
    const result = snapFurniturePosition(plan, item(), 540, 500);
    expect(result.xMm).toBe(500);
    expect(result.guides.some((g) => g.kind === "wall")).toBe(true);
    expect(result.guides.some((g) => g.kind === "align")).toBe(false);
  });
});
