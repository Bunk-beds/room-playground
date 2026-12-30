import { describe, expect, it } from "vitest";

import { nudgePushesHistory } from "@/state/nudge";

describe("arrow-nudge undo coalescing", () => {
  it("does not push a new undo entry within 300ms of the previous nudge", () => {
    expect(nudgePushesHistory(1000, 1200)).toBe(false);
    expect(nudgePushesHistory(1000, 1299)).toBe(false);
  });

  it("pushes a new undo entry once 300ms have passed", () => {
    expect(nudgePushesHistory(1000, 1300)).toBe(true);
    expect(nudgePushesHistory(0, 1000)).toBe(true); // first nudge of a burst (ref starts at 0)
  });
});
