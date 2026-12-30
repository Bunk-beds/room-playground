import * as THREE from "three";
import type { FurnitureCategory } from "@/types/room";

// Procedural furniture models for the 3D view. No assets, no React, no deps.
// Convention: group bbox centered on x/z, base at y=0, top at hM, fits within
// wM x hM x dM. Front faces +z (plan +y maps to world +z), so backs sit at -z.
// All parts are sized as fractions of w/h/d so every model fits by construction.

type Builder = (g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) => void;

const std = (color: THREE.Color, roughness = 0.75) =>
  new THREE.MeshStandardMaterial({ color, roughness });

const darker = (c: THREE.Color, f = 0.78) => c.clone().multiplyScalar(f);
const lighter = (c: THREE.Color, f = 1.18) => c.clone().multiplyScalar(f);

// Adds a shadow-casting box; y is the BOTTOM edge, not the center.
function box(
  g: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  yBottom: number,
  z: number,
  color: THREE.Color,
  roughness = 0.75,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color, roughness));
  m.position.set(x, yBottom + h / 2, z);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

// Four legs inset at the corners of a w x d footprint.
function legs(g: THREE.Group, w: number, h: number, d: number, thick: number, color: THREE.Color) {
  const ix = w / 2 - thick / 2;
  const iz = d / 2 - thick / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, thick, h, thick, sx * ix, 0, sz * iz, color);
}

function bed(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  const frameH = h * 0.3;
  const mattH = h * 0.2;
  box(g, w, frameH, d, 0, 0, 0, darker(c, 0.85)); // frame
  box(g, w, h * 0.75, d * 0.06, 0, 0, -d / 2 + d * 0.03, darker(c, 0.7)); // headboard at back
  box(g, w * 0.96, mattH, d * 0.9, 0, frameH, d * 0.03, lighter(c, 1.1)); // mattress
  box(g, w * 0.92, h * 0.07, d * 0.5, 0, frameH + mattH, d * 0.2, c); // duvet fold, front half
  for (const s of [-1, 1])
    box(g, w * 0.35, h * 0.09, d * 0.16, s * w * 0.25, frameH + mattH, -d * 0.3, lighter(c, 1.3)); // pillows
}

function wardrobe(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h * 0.94, d * 0.94, 0, 0, -d * 0.03, c); // carcass, recessed for doors
  box(g, w, h * 0.06, d, 0, h * 0.94, 0, darker(c, 0.8)); // top plinth
  const doorW = w / 2 - w * 0.02;
  for (const s of [-1, 1]) {
    box(g, doorW, h * 0.88, d * 0.06, s * (w / 4), h * 0.03, d / 2 - d * 0.03, darker(c, 0.9)); // door
    box(g, w * 0.02, h * 0.1, d * 0.02, s * w * 0.06, h * 0.45, d / 2 - d * 0.015, lighter(c, 1.3)); // handle
  }
}

function desk(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  const topH = Math.min(h * 0.06, 0.05);
  box(g, w, topH, d, 0, h - topH, 0, lighter(c, 1.05)); // top
  legs(g, w, h - topH, d, Math.min(w, d) * 0.06, darker(c, 0.85));
  box(g, w * 0.4, h * 0.18, d * 0.75, w * 0.25, h * 0.74, -d * 0.05, c); // drawer box under top
}

function sofa(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h * 0.4, d, 0, 0, 0, darker(c, 0.9)); // base
  box(g, w, h * 0.6, d * 0.22, 0, 0, -d / 2 + d * 0.11, c); // back at -z
  const armW = w * 0.1;
  for (const s of [-1, 1]) box(g, armW, h * 0.58, d, s * (w / 2 - armW / 2), 0, 0, c); // arms
  const inner = w - 2 * armW;
  for (const s of [-1, 1])
    box(g, inner / 2 - w * 0.02, h * 0.14, d * 0.6, s * (inner / 4), h * 0.4, d * 0.08, lighter(c, 1.08)); // cushions
}

function table(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  const topH = Math.min(h * 0.07, 0.06);
  box(g, w, topH, d, 0, h - topH, 0, lighter(c, 1.05)); // top
  legs(g, w, h - topH, d, Math.min(w, d) * 0.07, darker(c, 0.85));
}

function chair(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  const seatH = h * 0.5;
  legs(g, w, seatH, d, Math.min(w, d) * 0.08, darker(c, 0.85));
  box(g, w, h * 0.07, d, 0, seatH, 0, c); // seat
  box(g, w, h * 0.43, d * 0.1, 0, seatH + h * 0.07, -d / 2 + d * 0.05, c); // backrest at -z
}

function mirror(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h, d, 0, 0, 0, darker(c, 0.7)); // thin frame
  // ponytail: panel roughness 0.15 breaks the 0.6-0.85 range on purpose; a
  // matte "glass" reads as plastic. Revert to 0.6 if that matters more.
  box(g, w * 0.84, h * 0.92, d * 0.35, 0, h * 0.04, d * 0.3, lighter(c, 1.25), 0.15); // glossy panel
}

function storage(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h, d, 0, 0, 0, c); // carcass
  for (const f of [0.33, 0.66])
    box(g, w * 0.9, h * 0.015, d * 0.02, 0, h * f, d / 2 - d * 0.015, darker(c, 0.6)); // shelf lines
  for (const f of [0.16, 0.5, 0.83])
    box(g, w * 0.16, h * 0.03, d * 0.02, 0, h * f, d / 2 - d * 0.015, lighter(c, 1.3)); // handles
}

function nightstand(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h, d, 0, 0, 0, c); // carcass
  const dh = h * 0.4;
  for (const y of [h * 0.06, h * 0.52]) {
    box(g, w * 0.9, dh, d * 0.04, 0, y, d / 2 - d * 0.03, darker(c, 0.9)); // drawer front
    box(g, w * 0.2, h * 0.04, d * 0.02, 0, y + dh / 2 - h * 0.02, d / 2 - d * 0.015, lighter(c, 1.3)); // knob
  }
}

function rug(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h * 0.6, d, 0, 0, 0, c); // flat slab
  box(g, w * 0.9, h * 0.4, d * 0.9, 0, h * 0.6, 0, darker(c, 0.88)); // inset border field
}

function other(g: THREE.Group, w: number, h: number, d: number, c: THREE.Color) {
  box(g, w, h * 0.9, d, 0, 0, 0, c); // body
  box(g, w * 0.88, h * 0.1, d * 0.88, 0, h * 0.9, 0, lighter(c, 1.1)); // chamfer top cap
}

const BUILDERS: Record<FurnitureCategory, Builder> = {
  bed,
  wardrobe,
  desk,
  sofa,
  table,
  chair,
  mirror,
  storage,
  nightstand,
  rug,
  other,
};

// Deterministic per-instance tint so two items of one category never share the
// exact same hex. FNV-1a over the instanceId gives a factor in [0.96, 1.04];
// seeded by id (not Math.random) so colors survive scene rebuilds and
// selection changes. No id (unit tests, non-interactive callers) -> 1.
export function jitterFactor(instanceId?: string): number {
  if (!instanceId) return 1;
  let h = 2166136261;
  for (let i = 0; i < instanceId.length; i++) {
    h ^= instanceId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 0.96 + (0.08 * (h >>> 0)) / 4294967296;
}

export function buildFurnitureModel(
  category: FurnitureCategory,
  wM: number,
  hM: number,
  dM: number,
  baseHex: number,
  instanceId?: string,
): THREE.Group {
  const g = new THREE.Group();
  BUILDERS[category](g, wM, hM, dM, new THREE.Color(baseHex).multiplyScalar(jitterFactor(instanceId)));
  return g;
}
