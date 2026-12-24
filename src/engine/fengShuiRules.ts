import type { DeterministicResult, FengShuiFinding, PlacedFurniture, RoomPlan, RoomWall } from "@/types/room";
import {
  castRay,
  clearanceCorners,
  detectCollisions,
  furnitureCorners,
  minGapMm,
  pointInRoom,
  roomCentroid,
  type Pt,
} from "./geometry";

export const ENGINE_VERSION = "det-core/1.0";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function finding(
  ruleId: string,
  severity: FengShuiFinding["severity"],
  title: string,
  explanation: string,
  affectedItemIds: string[],
): FengShuiFinding {
  return { ruleId, source: "deterministic", severity, title, explanation, affectedItemIds };
}

function anchorsFor(plan: RoomPlan): PlacedFurniture[] {
  const type = plan.context.roomType;
  if (type === "bedroom" || type === "studio") return plan.furniture.filter((f) => f.category === "bed");
  if (type === "home_office") return plan.furniture.filter((f) => f.category === "desk");
  return [];
}

export function evaluateRoomDeterministic(plan: RoomPlan): DeterministicResult {
  const findings: FengShuiFinding[] = [];
  let ergonomics = 35;
  let formSchool = 35;

  // --- Ergonomics & circulation (0-35) -------------------------------------
  for (const c of detectCollisions(plan)) {
    if (c.kind === "outside-room") {
      ergonomics -= 5;
      findings.push(finding("erg.outside-room", "critical", `${c.itemId} extends outside the room`, "Part of this item falls outside the room polygon. Move it fully inside the walls.", [c.itemId]));
    } else if (c.kind === "overlap") {
      ergonomics -= 4;
      findings.push(finding("erg.overlap", "critical", `${c.itemId} overlaps ${c.withId}`, "Two obstacle items share floor space. Separate them.", [c.itemId, c.withId!]));
    } else if (c.kind === "door-swing") {
      ergonomics -= 5;
      findings.push(finding("erg.door-swing-blocked", "critical", `${c.itemId} blocks a door swing`, "Furniture sits inside the swing arc of an inward hinged door.", [c.itemId, c.withId!]));
    } else {
      ergonomics -= 2;
      findings.push(finding(`erg.${c.kind}-blocked`, "warning", `${c.itemId} sits against a ${c.kind}`, "Check protruding radiators, pillars, or swings for usable clearance.", [c.itemId, c.withId!]));
    }
  }

  const obstacles = plan.furniture.filter((f) => f.layer === "obstacle");
  const obstaclePolys = obstacles.map((f) => ({ item: f, poly: furnitureCorners(f) }));

  for (const item of obstacles) {
    const clear = clearanceCorners(item);
    if (!clear) continue;
    const zoneOutside = !clear.every((p) => pointInRoom(plan, p));
    const zoneBlocked = obstaclePolys.some(
      (o) => o.item.instanceId !== item.instanceId && overlapsSimple(clear, o.poly),
    );
    if (zoneOutside || zoneBlocked) {
      ergonomics -= 3;
      findings.push(finding("erg.clearance-blocked", "warning", `${item.label}: front clearance is blocked`, "The drawer/door pull-out zone in front of this item is obstructed or runs outside the room.", [item.instanceId]));
    }
  }

  // Walkway gaps between obstacle pairs.
  for (let i = 0; i < obstaclePolys.length; i++) {
    for (let j = i + 1; j < obstaclePolys.length; j++) {
      const a = obstaclePolys[i]!;
      const b = obstaclePolys[j]!;
      const cats = new Set([a.item.category, b.item.category]);
      if (cats.has("nightstand") && cats.has("bed")) continue; // intentional bedside adjacency
      if (cats.has("rug")) continue;
      const gap = minGapMm(a.poly, b.poly);
      if (gap > 0 && gap < 600) {
        ergonomics -= 3;
        findings.push(finding("erg.walkway-tight", "warning", `Walkway between ${a.item.label} and ${b.item.label} is under 600 mm`, `Gap is ${Math.round(gap)} mm. Aim for at least 750 mm for comfortable circulation.`, [a.item.instanceId, b.item.instanceId]));
      } else if (gap >= 600 && gap < 750) {
        ergonomics -= 1;
        findings.push(finding("erg.walkway-narrow", "warning", `Walkway between ${a.item.label} and ${b.item.label} is narrow`, `Gap is ${Math.round(gap)} mm, below the 750 mm ideal.`, [a.item.instanceId, b.item.instanceId]));
      }
    }
  }

  // Two-sided bed access for shared bedrooms.
  if (plan.context.occupants >= 2 && plan.context.roomType === "bedroom") {
    for (const bed of plan.furniture.filter((f) => f.category === "bed")) {
      const side = sideClearanceMm(plan, bed);
      if (side.minSideMm < 500) {
        ergonomics -= 4;
        findings.push(finding("erg.bed-one-sided", "warning", `${bed.label} is hard to access on one side`, `One side of the bed has only ${Math.round(side.minSideMm)} mm clearance. With ${plan.context.occupants} occupants, aim for 500 mm or more on both sides.`, [bed.instanceId]));
      }
    }
  }

  // --- Form School Feng Shui (0-35) -----------------------------------------
  const primaryDoor = plan.architecturalElements.find((el) => el.type === "door" && el.isPrimaryEntry === true);
  const anchors = anchorsFor(plan);

  if (primaryDoor) {
    const doorCenter = doorCenterMm(plan, primaryDoor);
    const obstaclePolysForSight = obstaclePolys
      .filter((o) => !anchors.some((a) => a.instanceId === o.item.instanceId))
      .map((o) => o.poly);

    for (const anchor of anchors) {
      const center = { x: anchor.xMm, y: anchor.yMm };
      const ray = castRay(center, angleTo(center, doorCenter), dist(center, doorCenter), obstaclePolysForSight);
      if (ray.blocked) {
        formSchool -= 6;
        findings.push(finding("fs.command-position", "warning", `${anchor.label} lacks a command position view of the entry`, "The primary anchor piece should have a clear line of sight to the entry door without being in line with it.", [anchor.instanceId, primaryDoor.id]));
      }
      // Coffin position: anchor directly in the doorway corridor.
      if (alignedWithDoorway(plan, primaryDoor, center)) {
        formSchool -= 8;
        findings.push(finding("fs.coffin-position", "critical", `${anchor.label} sits directly in line with the entry door`, "Form School treats a bed or desk aligned with the doorway path as coffin position. Shift it off the door axis.", [anchor.instanceId, primaryDoor.id]));
      }
    }
  }

  for (const bed of plan.furniture.filter((f) => f.category === "bed")) {
    const backing = headboardBacking(plan, bed);
    if (backing === "floating") {
      formSchool -= 6;
      findings.push(finding("fs.headboard-floating", "warning", `${bed.label} headboard is not against a solid wall`, "The headboard edge should rest against a solid wall segment for support.", [bed.instanceId]));
    } else if (backing === "window") {
      formSchool -= 6;
      findings.push(finding("fs.headboard-window", "warning", `${bed.label} headboard covers a window`, "Avoid placing the headboard over a window; qi and light flow directly across the sleeping position.", [bed.instanceId]));
    }
  }

  for (const mirror of plan.furniture.filter((f) => f.category === "mirror")) {
    const frontMid = frontEdgeMidpoint(mirror);
    const dir = mirror.rotationDeg;
    const ray = castRay(frontMid, dir, 3000, plan.furniture.filter((f) => f.category === "bed").map((b) => furnitureCorners(b)));
    if (ray.blocked) {
      formSchool -= 5;
      findings.push(finding("fs.mirror-sightline", "warning", `${mirror.label} reflects toward a bed`, "A mirror whose reflective face sees the bed is a Form School penalty. Rotate or relocate the mirror.", [mirror.instanceId]));
    }
  }

  for (const corner of concaveCorners(plan)) {
    const beds = plan.furniture.filter((f) => f.category === "bed");
    if (!beds.length) break;
    const bedCenter = { x: beds[0]!.xMm, y: beds[0]!.yMm };
    // the bed itself must not block its own sightline check
    const blocked = obstaclePolys.some(
      (o) => o.item.instanceId !== beds[0]!.instanceId && segmentBlocks(plan, corner, bedCenter, o.poly),
    );
    if (!blocked) {
      formSchool -= 4;
      findings.push(finding("fs.sharp-corner", "warning", "A sharp room corner points toward the bed", "Reposition the bed or soften the corner so it does not aim at the sleeping zone.", [beds[0]!.instanceId]));
      break; // one warning per plan is enough
    }
  }

  return {
    engineVersion: ENGINE_VERSION,
    ergonomics: clamp(ergonomics, 0, 35),
    formSchool: clamp(formSchool, 0, 35),
    findings,
  };
}

// --- helpers ---------------------------------------------------------------

function overlapsSimple(a: Pt[], b: Pt[]): boolean {
  // local SAT to avoid circular import churn; same strict test as geometry
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]!;
      const p2 = poly[(i + 1) % poly.length]!;
      const axis = { x: -(p2.y - p1.y), y: p2.x - p1.x };
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const p of a) { const v = p.x * axis.x + p.y * axis.y; minA = Math.min(minA, v); maxA = Math.max(maxA, v); }
      for (const p of b) { const v = p.x * axis.x + p.y * axis.y; minB = Math.min(minB, v); maxB = Math.max(maxB, v); }
      if (maxA <= minB || maxB <= minA) return false;
    }
  }
  return true;
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function angleTo(from: Pt, to: Pt): number {
  // angle whose +y-front direction (rotatePoint({0,1}, deg)) points at `to`
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return (Math.atan2(dy, dx) * 180) / Math.PI - 90;
}

function doorCenterMm(plan: RoomPlan, door: { wallId?: string; offsetMm?: number; widthMm: number }): Pt {
  const wall = plan.walls.find((w) => w.wallId === door.wallId);
  if (!wall) return roomCentroid(plan);
  const len = Math.hypot(wall.endMm.x - wall.startMm.x, wall.endMm.y - wall.startMm.y) || 1;
  const u = { x: (wall.endMm.x - wall.startMm.x) / len, y: (wall.endMm.y - wall.startMm.y) / len };
  const off = (door.offsetMm ?? 0) + door.widthMm / 2;
  return { x: wall.startMm.x + u.x * off, y: wall.startMm.y + u.y * off };
}

function alignedWithDoorway(plan: RoomPlan, door: { wallId?: string; offsetMm?: number; widthMm: number }, center: Pt): boolean {
  const wall = plan.walls.find((w) => w.wallId === door.wallId);
  if (!wall) return false;
  const len = Math.hypot(wall.endMm.x - wall.startMm.x, wall.endMm.y - wall.startMm.y) || 1;
  const u = { x: (wall.endMm.x - wall.startMm.x) / len, y: (wall.endMm.y - wall.startMm.y) / len };
  const n = { x: -u.y, y: u.x };
  const off = (door.offsetMm ?? 0) + door.widthMm / 2;
  const doorMid = { x: wall.startMm.x + u.x * off, y: wall.startMm.y + u.y * off };
  // corridor: within half door width along the wall axis, and on one side only
  const alongDist = Math.abs((center.x - doorMid.x) * u.x + (center.y - doorMid.y) * u.y);
  const sideDist = Math.abs((center.x - doorMid.x) * n.x + (center.y - doorMid.y) * n.y);
  return alongDist < door.widthMm / 2 && sideDist > 0 && sideDist < len;
}

function frontEdgeMidpoint(item: PlacedFurniture): Pt {
  const corners = furnitureCorners(item);
  // front edge = the edge whose midpoint is farthest along frontDirection
  const front = { x: Math.sin((item.rotationDeg * Math.PI) / 180) * -1, y: Math.cos((item.rotationDeg * Math.PI) / 180) };
  let best = corners[0]!;
  let bestScore = -Infinity;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const score = (mid.x - item.xMm) * front.x + (mid.y - item.yMm) * front.y;
    if (score > bestScore) { bestScore = score; best = mid; }
  }
  return best;
}

function headboardBacking(plan: RoomPlan, bed: PlacedFurniture): "solid" | "floating" | "window" | "unknown" {
  // headboard is the edge opposite the semantic front
  const corners = furnitureCorners(bed);
  const rot = (bed.rotationDeg * Math.PI) / 180;
  const back = { x: Math.sin(rot), y: -Math.cos(rot) }; // local -y direction
  let bestMid = corners[0]!;
  let bestScore = -Infinity;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const score = (mid.x - bed.xMm) * back.x + (mid.y - bed.yMm) * back.y;
    if (score > bestScore) { bestScore = score; bestMid = mid; }
  }
  // The headboard edge must sit close to a wall; "floating" means no wall near it.
  let nearest: { wall: RoomWall; perp: number } | null = null;
  for (const w of plan.walls) {
    const len = Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y) || 1;
    const u = { x: (w.endMm.x - w.startMm.x) / len, y: (w.endMm.y - w.startMm.y) / len };
    const dx = bestMid.x - w.startMm.x;
    const dy = bestMid.y - w.startMm.y;
    const t = dx * u.x + dy * u.y;
    const perp = Math.abs(dx * -u.y + dy * u.x);
    if (t >= -50 && t <= len + 50 && (!nearest || perp < nearest.perp)) {
      nearest = { wall: w, perp };
    }
  }
  if (!nearest || nearest.perp > 150) return "floating";
  // window overlap check on that wall
  const wall = nearest.wall;
  const wlen = Math.hypot(wall.endMm.x - wall.startMm.x, wall.endMm.y - wall.startMm.y) || 1;
  const wu = { x: (wall.endMm.x - wall.startMm.x) / wlen, y: (wall.endMm.y - wall.startMm.y) / wlen };
  const proj = corners.map((c) => (c.x - wall.startMm.x) * wu.x + (c.y - wall.startMm.y) * wu.y);
  const bedMin = Math.min(...proj);
  const bedMax = Math.max(...proj);
  for (const win of plan.architecturalElements.filter((e) => e.type === "window" && e.wallId === wall.wallId)) {
    const wOff = win.offsetMm ?? 0;
    if (wOff < bedMax && wOff + win.widthMm > bedMin) return "window";
  }
  return "solid";
}

function concaveCorners(plan: RoomPlan): Pt[] {
  const pts = plan.walls.map((w) => ({ x: w.startMm.x, y: w.startMm.y }));
  const out: Pt[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n]!;
    const b = pts[i]!;
    const c = pts[(i + 1) % n]!;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    // signed area of the room tells us which sign means concave
    const area = plan.walls.reduce((acc, w, k) => {
      const p = plan.walls[k]!;
      const q = plan.walls[(k + 1) % plan.walls.length]!;
      return acc + (p.startMm.x * q.startMm.y - q.startMm.x * p.startMm.y);
    }, 0);
    const concaveSign = area > 0 ? -1 : 1; // y-down screen coords
    if (Math.sign(cross) === concaveSign && Math.abs(cross) > 1e-6) out.push(b);
  }
  return out;
}

function segmentBlocks(plan: RoomPlan, from: Pt, to: Pt, poly: Pt[]): boolean {
  return segmentHitsPolygon(from, to, poly);
}

function segmentHitsPolygon(from: Pt, to: Pt, poly: Pt[]): boolean {
  const inside = (p: Pt) => {
    let cnt = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!;
      const b = poly[(i + 1) % poly.length]!;
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) cnt++;
    }
    return cnt % 2 === 1;
  };
  if (inside(from) || inside(to)) return true;
  const cross = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    const d1 = cross(from, to, p);
    const d2 = cross(from, to, q);
    const d3 = cross(p, q, from);
    const d4 = cross(p, q, to);
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  }
  return false;
}

/** Minimum clearance on the two local ±x sides of a bed. */
export function sideClearanceMm(plan: RoomPlan, bed: PlacedFurniture): { leftMm: number; rightMm: number; minSideMm: number } {
  const rot = (bed.rotationDeg * Math.PI) / 180;
  const sideDir = { x: Math.cos(rot), y: Math.sin(rot) }; // local +x
  const probes: Array<{ dir: Pt; label: "leftMm" | "rightMm" }> = [
    { dir: { x: -sideDir.x, y: -sideDir.y }, label: "leftMm" },
    { dir: sideDir, label: "rightMm" },
  ];
  const result = { leftMm: Infinity, rightMm: Infinity, minSideMm: Infinity };
  const obstaclePolys = plan.furniture
    .filter((f) => f.layer === "obstacle" && f.instanceId !== bed.instanceId)
    .map((f) => furnitureCorners(f));
  for (const probe of probes) {
    let min = Infinity;
    // sides run along the width axis: start just outside the side edge
    const base = {
      x: bed.xMm + probe.dir.x * (bed.widthMm / 2 + 1),
      y: bed.yMm + probe.dir.y * (bed.widthMm / 2 + 1),
    };
    // walk outward along the side normal in 25 mm steps until hitting wall/obstacle
    for (let step = 0; step < 60; step++) {
      const p = { x: base.x + probe.dir.x * step * 25, y: base.y + probe.dir.y * step * 25 };
      if (!pointInRoom(plan, p) || obstaclePolys.some((poly) => pointInPolygonLocal(p, poly))) {
        min = step * 25;
        break;
      }
    }
    result[probe.label] = min === Infinity ? 2000 : min;
    result.minSideMm = Math.min(result.minSideMm, result[probe.label]);
  }
  return result;
}

function pointInPolygonLocal(p: Pt, poly: Pt[]): boolean {
  let cnt = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) cnt++;
  }
  return cnt % 2 === 1;
}