import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildFurnitureModel, jitterFactor } from "@/engine/furnitureModels3d";

const meshColors = (g: THREE.Group) => {
  const out: number[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const c = (m.material as THREE.MeshStandardMaterial).color;
    out.push(c.r, c.g, c.b);
  });
  return out;
};

// One realistic case per category: bbox fit + base at y=0 + part count.
const CASES = [
  { category: "bed", w: 1.6, h: 0.55, d: 2.0, minChildren: 6 },
  { category: "wardrobe", w: 1.0, h: 2.01, d: 0.6, minChildren: 6 },
  { category: "desk", w: 1.4, h: 0.75, d: 0.7, minChildren: 6 },
  { category: "sofa", w: 2.2, h: 0.85, d: 0.9, minChildren: 6 },
  { category: "table", w: 1.6, h: 0.75, d: 0.9, minChildren: 5 },
  { category: "chair", w: 0.45, h: 0.9, d: 0.5, minChildren: 6 },
  { category: "mirror", w: 0.6, h: 1.8, d: 0.05, minChildren: 2 },
  { category: "storage", w: 0.8, h: 1.8, d: 0.45, minChildren: 6 },
  { category: "nightstand", w: 0.5, h: 0.55, d: 0.4, minChildren: 5 },
  { category: "rug", w: 2.0, h: 0.015, d: 1.4, minChildren: 2 },
  { category: "other", w: 0.6, h: 0.8, d: 0.6, minChildren: 2 },
] as const;

describe("buildFurnitureModel", () => {
  for (const c of CASES) {
    it(`${c.category} fits its bbox with base at y=0`, () => {
      const g = buildFurnitureModel(c.category, c.w, c.h, c.d, 0xc8dbe8);
      const bb = new THREE.Box3().setFromObject(g);
      const eps = 1e-6;
      expect(bb.min.x).toBeGreaterThanOrEqual(-c.w / 2 - eps);
      expect(bb.max.x).toBeLessThanOrEqual(c.w / 2 + eps);
      expect(bb.min.z).toBeGreaterThanOrEqual(-c.d / 2 - eps);
      expect(bb.max.z).toBeLessThanOrEqual(c.d / 2 + eps);
      expect(bb.min.y).toBeCloseTo(0, 6);
      expect(bb.max.y).toBeLessThanOrEqual(c.h + eps);
      expect(bb.max.y).toBeGreaterThan(0);
      expect(g.children.length).toBeGreaterThanOrEqual(c.minChildren);
      g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        expect(m.castShadow).toBe(true);
        expect(m.receiveShadow).toBe(true);
        expect((m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial).toBe(true);
      });
    });
  }
});

describe("per-instance color jitter", () => {
  const BASE = 0xc8dbe8;

  it("jitterFactor stays within +/-4% for many ids", () => {
    for (let i = 0; i < 2000; i++) {
      const f = jitterFactor(`item-${i}`);
      expect(f).toBeGreaterThanOrEqual(0.96 - 1e-9);
      expect(f).toBeLessThanOrEqual(1.04 + 1e-9);
    }
  });

  it("same id yields the same factor and identical colors across builds", () => {
    const f1 = jitterFactor("bed-alpha");
    expect(jitterFactor("bed-alpha")).toBe(f1);
    const a = meshColors(buildFurnitureModel("bed", 1.6, 0.55, 2.0, BASE, "bed-alpha"));
    const b = meshColors(buildFurnitureModel("bed", 1.6, 0.55, 2.0, BASE, "bed-alpha"));
    expect(b).toEqual(a);
  });

  it("different ids of the same category get different colors", () => {
    const seen = new Set<string>();
    for (const id of ["bed-1", "bed-2", "bed-3", "bed-4"]) {
      seen.add(meshColors(buildFurnitureModel("bed", 1.6, 0.55, 2.0, BASE, id)).join(","));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("jittered build scales every channel by exactly the factor vs unjittered", () => {
    const id = "bed-jitter";
    const f = jitterFactor(id);
    const plain = meshColors(buildFurnitureModel("sofa", 2.2, 0.85, 0.9, BASE));
    const jittered = meshColors(buildFurnitureModel("sofa", 2.2, 0.85, 0.9, BASE, id));
    expect(plain).not.toEqual(jittered);
    for (let i = 0; i < plain.length; i++) {
      expect(jittered[i]! / plain[i]!).toBeCloseTo(f, 5);
    }
  });
});