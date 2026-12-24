import { describe, expect, it } from "vitest";
import type { PlacedFurniture, RoomContext, RoomPlan } from "@/types/room";
import { createRectangleRoom } from "@/engine/roomPresets";
import { evaluateRoomDeterministic } from "@/engine/fengShuiRules";

function planWith(
  furniture: Partial<PlacedFurniture>[],
  context: Partial<RoomContext> = {},
): RoomPlan {
  const plan = createRectangleRoom();
  plan.furniture = furniture.map((f, i) => ({
    instanceId: `f${i + 1}`,
    catalogId: null,
    label: f.label ?? `Item ${i + 1}`,
    category: f.category ?? "other",
    layer: f.layer ?? "obstacle",
    xMm: f.xMm ?? 2000,
    yMm: f.yMm ?? 1500,
    widthMm: f.widthMm ?? 800,
    depthMm: f.depthMm ?? 600,
    rotationDeg: f.rotationDeg ?? 0,
    frontClearanceMm: f.frontClearanceMm ?? 0,
  }));
  plan.context = { ...plan.context, ...context };
  return plan;
}

const ruleIds = (result: { findings: { ruleId: string }[] }) => result.findings.map((f) => f.ruleId);

describe("evaluateRoomDeterministic", () => {
  it("scores an empty valid room perfectly", () => {
    const result = evaluateRoomDeterministic(createRectangleRoom());
    expect(result.ergonomics).toBe(35);
    expect(result.formSchool).toBe(35);
    expect(result.findings).toEqual([]);
  });

  it("flags furniture outside the room", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 5000, yMm: 1500, widthMm: 1500, depthMm: 2000 }]),
    );
    expect(ruleIds(result)).toContain("erg.outside-room");
    expect(result.ergonomics).toBe(30);
  });

  it("flags overlapping obstacles", () => {
    const result = evaluateRoomDeterministic(
      planWith([
        { category: "bed", xMm: 1000, yMm: 1000, widthMm: 1500, depthMm: 2000 },
        { category: "wardrobe", xMm: 1400, yMm: 1000 },
      ]),
    );
    expect(ruleIds(result)).toContain("erg.overlap");
    expect(result.ergonomics).toBe(31);
  });

  it("flags a bed in the doorway corridor (coffin position)", () => {
    // base room: door on the bottom wall centered at x=2000
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 2000, yMm: 1000, widthMm: 1500, depthMm: 2000 }]),
    );
    expect(ruleIds(result)).toContain("fs.coffin-position");
    expect(result.formSchool).toBeLessThan(35);
  });

  it("does not flag a bed placed against a side wall", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 1000, yMm: 1500, widthMm: 1500, depthMm: 2000, rotationDeg: 270 }]),
    );
    expect(ruleIds(result).filter((r) => r.startsWith("fs."))).toEqual([]);
    expect(result.formSchool).toBe(35);
    expect(result.ergonomics).toBe(35);
  });

  it("flags a mirror facing the bed", () => {
    const result = evaluateRoomDeterministic(
      planWith([
        { category: "bed", xMm: 1000, yMm: 1500, widthMm: 1500, depthMm: 2000, rotationDeg: 270 },
        { category: "mirror", xMm: 3800, yMm: 1500, widthMm: 600, depthMm: 100, rotationDeg: 90 },
      ]),
    );
    expect(ruleIds(result)).toContain("fs.mirror-sightline");
    expect(result.formSchool).toBe(30);
  });

  it("flags a walkway narrower than 750 mm", () => {
    const result = evaluateRoomDeterministic(
      planWith([
        { category: "wardrobe", xMm: 600, yMm: 300, widthMm: 800, depthMm: 600 },
        { category: "desk", xMm: 2000, yMm: 300, widthMm: 1200, depthMm: 600 },
      ]),
    );
    expect(ruleIds(result)).toContain("erg.walkway-tight");
    expect(result.ergonomics).toBe(32);
  });

  it("flags a bed with one side under 500 mm in a shared bedroom", () => {
    const result = evaluateRoomDeterministic(
      planWith(
        [{ category: "bed", xMm: 900, yMm: 1000, widthMm: 1500, depthMm: 2000 }],
        { occupants: 2 },
      ),
    );
    expect(ruleIds(result)).toContain("erg.bed-one-sided");
    expect(result.ergonomics).toBe(31);
  });

  it("does not flag one-sided beds for a single occupant", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 900, yMm: 1000, widthMm: 1500, depthMm: 2000 }], {
        occupants: 1,
      }),
    );
    expect(ruleIds(result)).not.toContain("erg.bed-one-sided");
  });
});