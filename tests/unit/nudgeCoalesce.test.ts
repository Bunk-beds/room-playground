import { describe, expect, it, vi } from "vitest";

// App.tsx transitively imports konva, whose node build requires the native
// canvas package; stub it since we only exercise the pure coalesce helper.
vi.mock("konva", () => ({ default: {} }));
vi.mock("react-konva", () => ({ Stage: () => null, Layer: () => null }));

import { nudgePushesHistory } from "@/App";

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
