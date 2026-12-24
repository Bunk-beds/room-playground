import { describe, expect, it } from "vitest";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { RoomPlan } from "@/types/room";
import {
  addVertexAt,
  moveVertex,
  moveWall,
  removeVertexAt,
  roomVertices,
  setWallLength,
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

  it("leaves other walls untouched", () => {
    const plan = rectangle();
    const before = plan.walls.map((w) => ({ ...w }));
    const walls = setWallLength(plan, plan.walls[0]!.wallId, 4500);
    for (let i = 1; i < walls.length; i++) {
      expect(walls[i]).toEqual(before[i]);
    }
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
});