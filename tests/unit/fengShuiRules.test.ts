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

  it("uses the item label, not its instanceId, in collision finding titles", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ label: "Freestanding Wardrobe", category: "wardrobe", xMm: 5000, yMm: 1500, widthMm: 1500, depthMm: 2000 }]),
    );
    const f = result.findings.find((x) => x.ruleId === "erg.outside-room")!;
    expect(f.title).toContain("Freestanding Wardrobe");
    expect(f.title).not.toMatch(/^[a-z0-9-]{6,}($|\s)/);
    expect(f.affectedItemIds).toEqual(["f1"]);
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

  it("does not flag a bed 2m from the door (beyond the 1500mm corridor cap)", () => {
    // base room: door on the bottom wall centered at x=2000, bed 2000mm deep from it
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 2000, yMm: 1000, widthMm: 1500, depthMm: 2000 }]),
    );
    expect(ruleIds(result)).not.toContain("fs.coffin-position");
  });

  it("flags a bed within 1.5m of the door (coffin position)", () => {
    // bed center 800mm from the door wall, on the door axis
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 2000, yMm: 2200, widthMm: 1500, depthMm: 1200 }]),
    );
    expect(ruleIds(result)).toContain("fs.coffin-position");
    expect(result.formSchool).toBeLessThan(35);
    const f = result.findings.find((x) => x.ruleId === "fs.coffin-position")!;
    expect(f.explanation).toContain("(heuristic)");
  });

  it("does not flag a bed placed against a side wall", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 1000, yMm: 1500, widthMm: 1500, depthMm: 2000, rotationDeg: 270 }]),
    );
    // the bed is not an anchor in a living room, so the coffin rule must not fire
    expect(ruleIds(result)).not.toContain("fs.coffin-position");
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

  it("flags a front clearance zone that runs outside the room", () => {
    const result = evaluateRoomDeterministic(
      planWith([
        // wardrobe against the bottom wall, drawer side facing the wall
        { category: "wardrobe", xMm: 600, yMm: 2700, widthMm: 800, depthMm: 600, frontClearanceMm: 600 },
      ]),
    );
    expect(ruleIds(result)).toContain("erg.clearance-blocked");
    expect(result.ergonomics).toBe(32);
  });

  it("flags furniture blocking a door swing", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "desk", xMm: 2200, yMm: 2600, widthMm: 1200, depthMm: 600 }]),
    );
    expect(ruleIds(result)).toContain("erg.door-swing-blocked");
    expect(result.ergonomics).toBe(30);
  });

  it("flags furniture sitting on a freestanding pillar", () => {
    const plan = planWith([{ category: "desk", xMm: 2000, yMm: 1500, widthMm: 1200, depthMm: 600 }]);
    plan.architecturalElements.push({
      id: "pil1",
      type: "pillar",
      xMm: 2000,
      yMm: 1500,
      widthMm: 400,
      depthMm: 400,
    });
    const result = evaluateRoomDeterministic(plan);
    expect(ruleIds(result)).toContain("erg.pillar-blocked");
    expect(result.ergonomics).toBe(33);
  });

  it("flags a narrow (600-750 mm) walkway with a lighter penalty", () => {
    const result = evaluateRoomDeterministic(
      planWith([
        { category: "wardrobe", xMm: 600, yMm: 300, widthMm: 800, depthMm: 600 },
        { category: "desk", xMm: 2275, yMm: 300, widthMm: 1200, depthMm: 600 },
      ]),
    );
    expect(ruleIds(result)).toContain("erg.walkway-narrow");
    expect(result.ergonomics).toBe(34);
  });

  it("flags a sharp room corner aimed at the bed in an L-shaped room", () => {
    const plan = createRectangleRoom();
    // L-shaped room: big square with the bottom-right quadrant removed
    plan.walls = [
      { wallId: "w1", startMm: { x: 0, y: 0 }, endMm: { x: 4000, y: 0 } },
      { wallId: "w2", startMm: { x: 4000, y: 0 }, endMm: { x: 4000, y: 2000 } },
      { wallId: "w3", startMm: { x: 4000, y: 2000 }, endMm: { x: 2000, y: 2000 } },
      { wallId: "w4", startMm: { x: 2000, y: 2000 }, endMm: { x: 2000, y: 4000 } },
      { wallId: "w5", startMm: { x: 2000, y: 4000 }, endMm: { x: 0, y: 4000 } },
      { wallId: "w6", startMm: { x: 0, y: 4000 }, endMm: { x: 0, y: 0 } },
    ];
    plan.architecturalElements = [];
    plan.furniture = [
      {
        instanceId: "bed1",
        catalogId: null,
        label: "Bed",
        category: "bed",
        layer: "obstacle",
        xMm: 1000,
        yMm: 2900,
        widthMm: 1500,
        depthMm: 2000,
        rotationDeg: 270,
        frontClearanceMm: 0,
      },
    ];
    const result = evaluateRoomDeterministic(plan);
    expect(ruleIds(result)).toContain("fs.sharp-corner");
    expect(result.formSchool).toBe(31);
  });

  it("uses the desk as the anchor in a home office", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "desk", xMm: 2000, yMm: 2200, widthMm: 1200, depthMm: 600 }], {
        roomType: "home_office",
      }),
    );
    expect(ruleIds(result)).toContain("fs.coffin-position");
    expect(result.formSchool).toBe(27);
  });

  it("has no anchors (and no Form School findings) in a living room", () => {
    const result = evaluateRoomDeterministic(
      planWith([{ category: "bed", xMm: 2000, yMm: 1000, widthMm: 1500, depthMm: 2000 }], {
        roomType: "living_room",
      }),
    );
    // the bed is not an anchor in a living room, so the coffin rule must not fire
    expect(ruleIds(result)).not.toContain("fs.coffin-position");
  });
});