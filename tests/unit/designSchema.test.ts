import { describe, expect, it } from "vitest";
import { createRectangleRoom } from "@/engine/roomPresets";
import { decodePlanFromHash, encodePlanToHash, parsePlanJson } from "@/state/persistence";
import { DESIGN_DEFAULTS, DESIGN_PRESETS, DesignSchema, type Design } from "@/types/room";

const SPEC_DEFAULTS = {
  wallColor: "#f5f1e8",
  wallPattern: "plain",
  accentWallId: null,
  floorColor: "#d9cbb8",
  floorPattern: "plain",
  windowFrame: "#3d3a33",
  windowGlass: "clear",
  windowMullions: 1,
  doorColor: "#f5f1e8",
  accentColor: "#9fb3c8",
  skirtingMm: 15,
  floorSlopeDeg: 0,
  floorSlopeAxis: "x",
};

describe("design schema backward compatibility", () => {
  it("parses an old plan (no design key); effective design equals the defaults", () => {
    const raw = JSON.parse(JSON.stringify(createRectangleRoom()));
    delete raw.design;
    const { plan, error } = parsePlanJson(JSON.stringify(raw));
    expect(error).toBeUndefined();
    // Old plans keep `design` absent; DESIGN_DEFAULTS is the canonical fill.
    expect(plan?.design ?? DESIGN_DEFAULTS).toEqual(SPEC_DEFAULTS);
  });

  it("fills defaults for a partial design block", () => {
    const raw = { ...createRectangleRoom(), design: { floorPattern: "wood" } };
    const { plan, error } = parsePlanJson(JSON.stringify(raw));
    expect(error).toBeUndefined();
    expect(plan?.design).toEqual({ ...SPEC_DEFAULTS, floorPattern: "wood" });
  });

  it("round-trips a full design block through the URL hash", () => {
    const design: Design = {
      wallColor: "#b8c4b1",
      wallPattern: "stripe",
      accentWallId: "w2",
      floorColor: "#8a6f4d",
      floorPattern: "wood",
      windowFrame: "#5b8db8",
      windowGlass: "tinted",
      windowMullions: 2,
      doorColor: "#c8b08f",
      accentColor: "#b98f85",
      skirtingMm: 20,
      floorSlopeDeg: 4,
      floorSlopeAxis: "y",
    };
    const plan = { ...createRectangleRoom(), design };
    const { hash } = encodePlanToHash(plan);
    const { plan: decoded, error } = decodePlanFromHash(hash);
    expect(error).toBeUndefined();
    expect(decoded?.design).toEqual(design);
  });
});

describe("skirtingMm", () => {
  it("defaults to 15 when the design block is absent or empty", () => {
    expect(DESIGN_DEFAULTS.skirtingMm).toBe(15);
    expect(DesignSchema.parse({}).skirtingMm).toBe(15);
  });

  it("accepts the 0..50 bounds", () => {
    expect(DesignSchema.safeParse({ skirtingMm: 0 }).success).toBe(true);
    expect(DesignSchema.safeParse({ skirtingMm: 50 }).success).toBe(true);
  });

  it("rejects out-of-range and non-integer values", () => {
    expect(DesignSchema.safeParse({ skirtingMm: -1 }).success).toBe(false);
    expect(DesignSchema.safeParse({ skirtingMm: 51 }).success).toBe(false);
    expect(DesignSchema.safeParse({ skirtingMm: 12.5 }).success).toBe(false);
  });
});

describe("DESIGN_PRESETS", () => {
  it("has valid hexes and the required counts", () => {
    const all = [
      ...DESIGN_PRESETS.wallColors,
      ...DESIGN_PRESETS.floorColors,
      ...DESIGN_PRESETS.windowFrameColors,
      ...DESIGN_PRESETS.doorColors,
      ...DESIGN_PRESETS.accentColors,
    ];
    expect(all.every((hex) => /^#[0-9a-f]{6}$/i.test(hex))).toBe(true);
    expect(DESIGN_PRESETS.wallColors).toHaveLength(12);
    expect(DESIGN_PRESETS.floorColors).toHaveLength(8);
    expect(DESIGN_PRESETS.windowFrameColors).toHaveLength(4);
    expect(DESIGN_PRESETS.doorColors).toHaveLength(4);
    expect(DESIGN_PRESETS.accentColors).toHaveLength(8);
    expect(DESIGN_PRESETS.windowFrameColors).toEqual(["#3d3a33", "#f5f1e8", "#8a6f4d", "#5b8db8"]);
  });
});