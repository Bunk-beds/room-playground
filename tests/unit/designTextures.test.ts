import * as THREE from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { floorTexture, wallTexture } from "@/engine/designTextures";

// Stub the canvas 2D context and count draw calls per method.
function stubContext() {
  const calls: Record<string, number> & { sets: Record<string, unknown[]> } = { sets: {} } as never;
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (_t, prop: string) => () => {
      calls[prop] = (calls[prop] ?? 0) + 1;
      return undefined;
    },
    set: (_t, prop: string, value: unknown) => {
      (calls.sets[prop] ??= []).push(value);
      return true;
    },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx);
  return calls;
}

afterEach(() => vi.restoreAllMocks());

describe("wallTexture", () => {
  it("plain is a single base fill with no pattern calls", () => {
    const calls = stubContext();
    const tex = wallTexture("plain", "#f5f1e8");
    expect(tex).toBeInstanceOf(THREE.CanvasTexture);
    expect(calls.fillRect).toBe(1);
    expect(calls.arc).toBeUndefined();
    expect(calls.strokeRect).toBeUndefined();
  });

  it("stripe draws vertical lines on top of the base fill", () => {
    const calls = stubContext();
    wallTexture("stripe", "#ece5d8");
    expect(calls.fillRect).toBeGreaterThan(4); // base + vertical line strips
  });

  it("dot draws a polka-dot grid", () => {
    const calls = stubContext();
    wallTexture("dot", "#b8c4b1");
    expect(calls.arc).toBeGreaterThan(0);
    expect(calls.fill).toBeGreaterThan(0);
  });

  it("panel draws recessed rectangle outlines", () => {
    const calls = stubContext();
    wallTexture("panel", "#ded5c4");
    expect(calls.strokeRect).toBeGreaterThanOrEqual(2);
  });
});

describe("floorTexture", () => {
  it("plain is a single base fill", () => {
    const calls = stubContext();
    floorTexture("plain", "#d9cbb8");
    expect(calls.fillRect).toBe(1);
    expect(calls.stroke).toBeUndefined();
  });

  it("wood draws high-contrast plank bands and bold grain", () => {
    const calls = stubContext();
    floorTexture("wood", "#a98f6f");
    expect(calls.stroke).toBeGreaterThanOrEqual(30); // 24 grain + 5 seams + 4 butt joints
    expect(calls.fillRect).toBeGreaterThanOrEqual(5); // base fill + 4 plank bands
    expect(new Set(calls.sets.fillStyle).size).toBeGreaterThanOrEqual(3); // base + 2 band shades
    expect(new Set(calls.sets.strokeStyle).size).toBeGreaterThanOrEqual(3); // 2 grain + seam shades
  });

  it("tile draws grid lines", () => {
    const calls = stubContext();
    floorTexture("tile", "#b0aaa0");
    expect(calls.stroke).toBeGreaterThanOrEqual(6); // 3 vertical + 3 horizontal
  });

  it("concrete draws noise specks", () => {
    const calls = stubContext();
    floorTexture("concrete", "#9a958c");
    expect(calls.fillRect).toBeGreaterThan(100);
  });
});

describe("texture wrap settings", () => {
  it("textures tile in both directions", () => {
    stubContext();
    for (const tex of [wallTexture("stripe", "#ffffff"), floorTexture("wood", "#ffffff")]) {
      expect(tex.wrapS).toBe(THREE.RepeatWrapping);
      expect(tex.wrapT).toBe(THREE.RepeatWrapping);
    }
  });
});