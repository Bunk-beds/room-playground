import { describe, expect, it } from "vitest";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { RoomPlan } from "@/types/room";
import { pointInPolygon } from "@/engine/geometry";
import {
  addVertexAt,
  closeWallLoop,
  extendVertexBay,
  moveVertex,
  moveWall,
  removeVertexAt,
  roomVertices,
  setWallLength,
  snapVertexOrtho,
  wallLengthMm,
} from "@/engine/wallEdit";

/** A wall chain is closed when every wall's end meets the next wall's start. */
function expectClosedChain(plan: RoomPlan) {
  for (let i = 0; i < plan.walls.length; i++) {
    const end = plan.walls[i]!.endMm;
    const next = plan.walls[(i + 1) % plan.walls.length]!.startMm;
    expect(Math.hypot(end.x - next.x, end.y - next.y)).toBeLessThanOrEqual(0.5);
  }
}

const rectangle = () => createRectangleRoom();

describe("wallLengthMm", () => {
  it("measures an axis-aligned wall", () => {
    const plan = rectangle();
    expect(wallLengthMm(plan.walls[0]!)).toBe(4000);
  });
});

describe("roomVertices", () => {
  it("deduplicates shared endpoints of a rectangle", () => {
    expect(roomVertices(rectangle())).toHaveLength(4);
  });
});

describe("setWallLength", () => {
  it("moves the end to the exact length keeping start and direction", () => {
    const plan = rectangle();
    const walls = setWallLength(plan, plan.walls[0]!.wallId, 5000);
    const w = walls[0]!;
    expect(w.startMm).toEqual({ x: 0, y: 0 });
    expect(wallLengthMm(w)).toBe(5000);
    // direction preserved: still horizontal
    expect(w.endMm.y).toBe(w.startMm.y);
  });

  it("clamps to schema limits", () => {
    const plan = rectangle();
    const id = plan.walls[0]!.wallId;
    expect(wallLengthMm(setWallLength(plan, id, 100)[0]!)).toBe(300);
    expect(wallLengthMm(setWallLength(plan, id, 99999)[0]!)).toBe(25000);
  });

  it("shifts the perpendicular next wall and the closing wall, leaving the far wall untouched", () => {
    const plan = rectangle();
    const before = plan.walls.map((w) => ({ ...w }));
    const walls = setWallLength(plan, plan.walls[0]!.wallId, 4500);
    expect(walls[3]).toEqual(before[3]);
    expect(walls[1]!.startMm).toEqual({ x: 4500, y: 0 });
    expect(walls[1]!.endMm).toEqual({ x: 4500, y: 3000 });
    expect(walls[2]!.startMm).toEqual({ x: 4500, y: 3000 });
    expect(walls[2]!.endMm).toEqual({ x: 0, y: 3000 });
    expectClosedChain({ ...plan, walls });
  });

  it("on a rectangle's top wall keeps all 4 corners orthogonal (rectangle stays a rectangle)", () => {
    const plan = rectangle();
    const walls = setWallLength(plan, plan.walls[0]!.wallId, 5000);
    // Resized walls take the new length; the perpendicular wall keeps its length.
    expect(wallLengthMm(walls[0]!)).toBe(5000);
    expect(wallLengthMm(walls[1]!)).toBe(3000);
    expect(wallLengthMm(walls[2]!)).toBe(5000);
    expect(wallLengthMm(walls[3]!)).toBe(3000);
    // Every adjacent pair is still perpendicular, not a trapezoid.
    for (let i = 0; i < walls.length; i++) {
      const a = walls[i]!;
      const b = walls[(i + 1) % walls.length]!;
      const dot =
        (a.endMm.x - a.startMm.x) * (b.endMm.x - b.startMm.x) +
        (a.endMm.y - a.startMm.y) * (b.endMm.y - b.startMm.y);
      expect(Math.abs(dot)).toBe(0);
    }
    expectClosedChain({ ...plan, walls });
    // Shrinking behaves the same.
    const shrunk = setWallLength(plan, plan.walls[0]!.wallId, 3000);
    expect(wallLengthMm(shrunk[1]!)).toBe(3000);
    expect(shrunk[1]!.startMm).toEqual({ x: 3000, y: 0 });
    expect(shrunk[2]!.startMm).toEqual({ x: 3000, y: 3000 });
    expectClosedChain({ ...plan, walls: shrunk });
  });

  it("with a non-perpendicular next wall only moves its start, keeping the chain closed", () => {
    const plan: RoomPlan = {
      ...rectangle(),
      walls: [
        { wallId: "a", startMm: { x: 0, y: 0 }, endMm: { x: 4000, y: 0 } },
        { wallId: "b", startMm: { x: 4000, y: 0 }, endMm: { x: 5000, y: 3000 } },
        { wallId: "c", startMm: { x: 5000, y: 3000 }, endMm: { x: 0, y: 3000 } },
        { wallId: "d", startMm: { x: 0, y: 3000 }, endMm: { x: 0, y: 0 } },
      ],
    };
    const walls = setWallLength(plan, "a", 5000);
    expect(walls[1]!.startMm).toEqual({ x: 5000, y: 0 });
    expect(walls[1]!.endMm).toEqual({ x: 5000, y: 3000 });
    expectClosedChain({ ...plan, walls });
  });
});

describe("snapVertexOrtho", () => {
  // Corner (4000, 0): neighbours are (0, 0) via the incoming wall and
  // (4000, 3000) via the outgoing wall.
  const corner = () => rectangle().walls[0]!.endMm;

  it("snaps X and Y to neighbouring vertices within threshold", () => {
    const plan = rectangle();
    expect(snapVertexOrtho(plan, corner(), { x: 4030, y: 40 })).toEqual({ x: 4000, y: 0 });
    expect(snapVertexOrtho(plan, corner(), { x: 30, y: 2990 })).toEqual({ x: 0, y: 3000 });
  });

  it("snaps each axis independently and leaves points outside threshold alone", () => {
    const plan = rectangle();
    expect(snapVertexOrtho(plan, corner(), { x: 4030, y: 200 })).toEqual({ x: 4000, y: 200 });
    expect(snapVertexOrtho(plan, corner(), { x: 4200, y: 40 })).toEqual({ x: 4200, y: 0 });
    expect(snapVertexOrtho(plan, corner(), { x: 4200, y: 200 })).toEqual({ x: 4200, y: 200 });
    expect(snapVertexOrtho(plan, corner(), { x: 4030, y: 40 }, 20)).toEqual({ x: 4030, y: 40 });
    expect(snapVertexOrtho(plan, { x: 999, y: 999 }, { x: 4030, y: 40 })).toEqual({ x: 4030, y: 40 });
  });
});

describe("moveVertex", () => {
  it("moves both walls meeting at a shared vertex and keeps the chain closed", () => {
    const plan = rectangle();
    const corner = plan.walls[0]!.endMm; // (4000, 0)
    const walls = moveVertex(plan, corner, { x: 4500, y: 100 });
    // exactly two walls referenced the old corner; both moved
    const moved = walls.filter(
      (w) =>
        (w.startMm.x === 4500 && w.startMm.y === 100) || (w.endMm.x === 4500 && w.endMm.y === 100),
    );
    expect(moved).toHaveLength(2);
    // no wall references the old corner any more
    expect(
      walls.some((w) => (w.startMm.x === 4000 && w.startMm.y === 0) || (w.endMm.x === 4000 && w.endMm.y === 0)),
    ).toBe(false);
    expectClosedChain({ ...plan, walls });
  });

  it("returns plan.walls unchanged when a move would shorten an adjacent wall below 300mm", () => {
    const plan = rectangle();
    const corner = plan.walls[0]!.endMm; // (4000, 0)
    expect(moveVertex(plan, corner, { x: 100, y: 0 })).toBe(plan.walls);
  });
});

describe("addVertexAt", () => {
  it("splits a wall at the midpoint into two walls sharing the cut", () => {
    const plan = rectangle();
    const w = plan.walls[0]!;
    const mid = { x: (w.startMm.x + w.endMm.x) / 2, y: (w.startMm.y + w.endMm.y) / 2 };
    const walls = addVertexAt(plan, w.wallId, mid)!;
    expect(walls).toHaveLength(plan.walls.length + 1);
    const cutWalls = walls.filter(
      (x) => (x.startMm.x === mid.x && x.startMm.y === mid.y) || (x.endMm.x === mid.x && x.endMm.y === mid.y),
    );
    expect(cutWalls).toHaveLength(2);
    expectClosedChain({ ...plan, walls });
  });

  it("rejects cuts too close to an endpoint or an unknown wall", () => {
    const plan = rectangle();
    const w = plan.walls[0]!;
    expect(addVertexAt(plan, w.wallId, { x: w.startMm.x + 100, y: w.startMm.y })).toBeNull();
    expect(addVertexAt(plan, "nope", { x: 2000, y: 0 })).toBeNull();
  });
});

describe("removeVertexAt", () => {
  it("merges the two walls meeting at a vertex", () => {
    const plan = rectangle();
    const w0 = plan.walls[0]!;
    const split = addVertexAt(plan, w0.wallId, { x: 2000, y: 0 })!;
    const secondId = split[1]!.wallId;
    const withCut: RoomPlan = { ...plan, walls: split };
    const vertex = { x: 2000, y: 0 };
    const walls = removeVertexAt(withCut, vertex)!;
    expect(walls).toHaveLength(4);
    // the merged wall keeps the id of the wall that started at the vertex
    const merged = walls.find((w) => w.wallId === secondId)!;
    expect(merged.startMm).toEqual(w0.startMm);
    expect(merged.endMm).toEqual(w0.endMm);
    expectClosedChain({ ...plan, walls });
  });

  it("refuses to drop below three walls or at a non-shared point", () => {
    const triangle: RoomPlan = {
      ...rectangle(),
      walls: [
        { wallId: "a", startMm: { x: 0, y: 0 }, endMm: { x: 4000, y: 0 } },
        { wallId: "b", startMm: { x: 4000, y: 0 }, endMm: { x: 4000, y: 3000 } },
        { wallId: "c", startMm: { x: 4000, y: 3000 }, endMm: { x: 0, y: 0 } },
      ],
    };
    expect(removeVertexAt(triangle, { x: 4000, y: 0 })).toBeNull();
    expect(removeVertexAt(rectangle(), { x: 1234, y: 567 })).toBeNull();
  });
});

describe("moveWall", () => {
  it("translates a wall and stretches adjacent walls while keeping the polygon closed", () => {
    const plan = rectangle();
    const topId = plan.walls[0]!.wallId;
    const walls = moveWall(plan, topId, 0, -500);
    expect(walls[0]!.startMm).toEqual({ x: 0, y: -500 });
    expect(walls[0]!.endMm).toEqual({ x: 4000, y: -500 });
    expect(wallLengthMm(walls[1]!)).toBe(3500);
    expectClosedChain({ ...plan, walls });
  });

  it("returns plan.walls unchanged when a translation would shorten an adjacent wall below 300mm", () => {
    const plan = rectangle();
    const topId = plan.walls[0]!.wallId;
    // +2800 in y leaves adjacent walls only 200mm long.
    expect(moveWall(plan, topId, 0, 2800)).toBe(plan.walls);
  });
});

describe("closeWallLoop", () => {
  it("leaves closed loops untouched", () => {
    expect(closeWallLoop(rectangle().walls)).toEqual(rectangle().walls);
  });

  it("snaps dangling wall ends onto the next start without moving starts", () => {
    const plan = rectangle();
    // legacy pre-fix state: a length edit moved only the right wall's end
    const broken = plan.walls.map((w, i) => (i === 1 ? { ...w, endMm: { x: w.endMm.x, y: w.endMm.y + 1100 } } : w));
    const fixed = closeWallLoop(broken);
    expect(fixed.map((w) => w.startMm)).toEqual(broken.map((w) => w.startMm));
    expectClosedChain({ ...plan, walls: fixed });
  });
});
describe("extendVertexBay", () => {
  it("cuts a closed orthogonal bay when a corner is dragged outward", () => {
    const plan = rectangle();
    const walls = extendVertexBay(plan, { x: 0, y: 0 }, { x: -600, y: -600 })!;
    expect(walls).toHaveLength(plan.walls.length + 2);
    for (const w of walls) {
      expect(w.startMm.x === w.endMm.x || w.startMm.y === w.endMm.y).toBe(true);
    }
    expectClosedChain({ ...plan, walls });
    // the outer corner sticks out of the original room polygon
    expect(pointInPolygon({ x: -600, y: -600 }, roomVertices(plan))).toBe(false);
    // the inner corners sit on the original wall lines x=0 and y=0
    const points = walls.flatMap((w) => [w.startMm, w.endMm]);
    expect(points).toContainEqual({ x: 0, y: -600 });
    expect(points).toContainEqual({ x: -600, y: 0 });
  });

  it("cuts a rectangular bump at a mid-wall (split) vertex", () => {
    const base = rectangle();
    // right wall w2 split at (4000,1500), like the double-click split tool
    const plan: RoomPlan = {
      ...base,
      walls: [
        base.walls[0]!,
        { wallId: "w2", startMm: { x: 4000, y: 0 }, endMm: { x: 4000, y: 1500 } },
        { wallId: "w2-half", startMm: { x: 4000, y: 1500 }, endMm: { x: 4000, y: 3000 } },
        ...base.walls.slice(2),
      ],
    };
    const walls = extendVertexBay(plan, { x: 4000, y: 1500 }, { x: 4700, y: 2200 })!;
    expect(walls).toHaveLength(plan.walls.length + 3);
    for (const w of walls) {
      expect(w.startMm.x === w.endMm.x || w.startMm.y === w.endMm.y).toBe(true);
    }
    expectClosedChain({ ...plan, walls });
    const points = walls.flatMap((w) => [w.startMm, w.endMm]);
    expect(points).toContainEqual({ x: 4700, y: 1500 });
    expect(points).toContainEqual({ x: 4700, y: 2200 });
    expect(points).toContainEqual({ x: 4000, y: 2200 });
    // incoming wall untouched, outgoing wall re-seated on the original line
    expect(walls.find((w) => w.wallId === "w2")!.endMm).toEqual({ x: 4000, y: 1500 });
    expect(walls.find((w) => w.wallId === "w2-half")!.startMm).toEqual({ x: 4000, y: 2200 });
  });

  it("puts the leg continuing a vertical incoming wall's axis first", () => {
    const plan = rectangle();
    // corner (0,0): the incoming wall w4 runs vertically, so the vertical leg leads
    const walls = extendVertexBay(plan, { x: 0, y: 0 }, { x: -600, y: -600 })!;
    const b1 = walls.find((w) => w.wallId === "w4-b1")!;
    const b2 = walls.find((w) => w.wallId === "w4-b2")!;
    expect(b1.startMm).toEqual({ x: 0, y: -600 });
    expect(b1.endMm).toEqual({ x: -600, y: -600 });
    expect(b2.startMm).toEqual({ x: -600, y: -600 });
    expect(b2.endMm).toEqual({ x: -600, y: 0 });
  });

  it("puts the leg continuing a horizontal incoming wall's axis first", () => {
    const plan = rectangle();
    // corner (4000,0): the incoming wall w1 runs horizontally
    const walls = extendVertexBay(plan, { x: 4000, y: 0 }, { x: 4600, y: -600 })!;
    const b1 = walls.find((w) => w.wallId === "w1-b1")!;
    expect(b1.startMm).toEqual({ x: 4600, y: 0 });
    expect(b1.endMm).toEqual({ x: 4600, y: -600 });
    expectClosedChain({ ...plan, walls });
  });

  it("falls back to moveVertex when only one leg is meaningful", () => {
    const plan = rectangle();
    const walls = extendVertexBay(plan, { x: 0, y: 0 }, { x: -600, y: -50 })!;
    expect(walls).toEqual(moveVertex(plan, { x: 0, y: 0 }, { x: -600, y: -50 }));
  });

  it("returns null when both legs are below 300mm", () => {
    expect(extendVertexBay(rectangle(), { x: 0, y: 0 }, { x: -100, y: -100 })).toBeNull();
  });

  it("returns null when the target is inside the room", () => {
    expect(extendVertexBay(rectangle(), { x: 0, y: 0 }, { x: 1000, y: 1000 })).toBeNull();
  });

  it("returns null when the bay would shorten a wall below 300mm", () => {
    // dragging mostly along the incoming vertical wall leaves w4 only 100mm long
    expect(extendVertexBay(rectangle(), { x: 0, y: 0 }, { x: -600, y: 2900 })).toBeNull();
  });
});
