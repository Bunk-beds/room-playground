import { describe, expect, it } from "vitest";
import { scoreDeltaLabel } from "@/engine/scoreDelta";

describe("scoreDeltaLabel", () => {
  it("returns null when the score is unchanged", () => {
    expect(scoreDeltaLabel(30, 30)).toBeNull();
  });

  it("labels a gain with a plus sign", () => {
    expect(scoreDeltaLabel(31, 35)).toBe("Ergonomics +4");
  });

  it("labels a loss with a minus sign", () => {
    expect(scoreDeltaLabel(34, 32)).toBe("Ergonomics -2");
  });

  it("rounds fractional deltas to whole points", () => {
    expect(scoreDeltaLabel(30, 30.6)).toBe("Ergonomics +1");
    expect(scoreDeltaLabel(30, 30.4)).toBeNull();
  });
});
