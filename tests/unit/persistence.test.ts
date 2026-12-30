import { describe, expect, it, beforeEach } from "vitest";
import { createRectangleRoom } from "@/engine/roomPresets";
import {
  decodePlanFromHash,
  deleteBoard,
  encodePlanToHash,
  getActiveBoardId,
  getBoard,
  listBoards,
  parsePlanJson,
  setActiveBoardId,
  upsertBoard,
} from "@/state/persistence";
import type { RoomPlan } from "@/types/room";

function samplePlan(): RoomPlan {
  const plan = createRectangleRoom();
  plan.furniture = [
    {
      instanceId: "bed1",
      catalogId: "ikea/malm-bed-double",
      label: "Malma bed",
      category: "bed",
      layer: "obstacle",
      xMm: 1000,
      yMm: 1500,
      widthMm: 1500,
      depthMm: 2000,
      rotationDeg: 270,
      frontClearanceMm: 0,
    },
  ];
  return plan;
}

describe("hash encoding", () => {
  it("round-trips a plan through the URL hash", () => {
    const plan = samplePlan();
    const { hash } = encodePlanToHash(plan);
    expect(hash.startsWith("#plan=")).toBe(true);
    const { plan: decoded } = decodePlanFromHash(hash);
    expect(decoded).toEqual(plan);
  });

  it("reports an error for a missing plan", () => {
    const { plan, error } = decodePlanFromHash("#other=1");
    expect(plan).toBeUndefined();
    expect(error).toBeTruthy();
  });

  it("reports an error for a corrupt payload", () => {
    const { plan, error } = decodePlanFromHash("#plan=%%%not-base64%%%");
    expect(plan).toBeUndefined();
    expect(error).toBeTruthy();
  });
});

describe("JSON import", () => {
  it("rejects furniture coordinates beyond ±100000mm", () => {
    const plan = samplePlan();
    plan.furniture[0]!.xMm = 1e12;
    const { plan: bad, error } = parsePlanJson(JSON.stringify(plan));
    expect(bad).toBeUndefined();
    expect(error).toBeTruthy();
    plan.furniture[0]!.xMm = 1000;
    plan.furniture[0]!.yMm = -1e12;
    const bad2 = parsePlanJson(JSON.stringify(plan));
    expect(bad2.plan).toBeUndefined();
    expect(bad2.error).toBeTruthy();
  });

  it("parses a valid plan", () => {
    const { plan, error } = parsePlanJson(JSON.stringify(samplePlan()));
    expect(error).toBeUndefined();
    expect(plan?.furniture).toHaveLength(1);
  });

  it("rejects invalid JSON", () => {
    const { plan, error } = parsePlanJson("{not json");
    expect(plan).toBeUndefined();
    expect(error).toBeTruthy();
  });

  it("rejects schema-invalid plans", () => {
    const { plan, error } = parsePlanJson(JSON.stringify({ walls: [] }));
    expect(plan).toBeUndefined();
    expect(error).toBeTruthy();
  });
});

describe("board storage", () => {
  beforeEach(() => localStorage.clear());

  it("round-trips boards sorted by updatedAt", () => {
    upsertBoard({ id: "b1", name: "One", updatedAt: 100, plan: samplePlan() });
    upsertBoard({ id: "b2", name: "Two", updatedAt: 200, plan: samplePlan() });
    upsertBoard({ id: "b1", name: "One renamed", updatedAt: 300, plan: samplePlan() });
    const boards = listBoards();
    expect(boards.map((b) => b.id)).toEqual(["b1", "b2"]);
    expect(boards[0]!.name).toBe("One renamed");
  });

  it("getBoard returns null for unknown and missing ids", () => {
    expect(getBoard(null)).toBeNull();
    expect(getBoard("nope")).toBeNull();
    upsertBoard({ id: "b1", name: "One", updatedAt: 1, plan: samplePlan() });
    expect(getBoard("b1")?.name).toBe("One");
  });

  it("deleteBoard removes the board and clears the active pointer", () => {
    upsertBoard({ id: "b1", name: "One", updatedAt: 1, plan: samplePlan() });
    upsertBoard({ id: "b2", name: "Two", updatedAt: 2, plan: samplePlan() });
    setActiveBoardId("b1");
    deleteBoard("b1");
    expect(getActiveBoardId()).toBeNull();
    expect(listBoards().map((b) => b.id)).toEqual(["b2"]);
  });

  it("drops boards whose plan fails schema validation", () => {
    localStorage.setItem(
      "room-playground:boards",
      JSON.stringify([
        { id: "ok", name: "Ok", updatedAt: 1, plan: samplePlan() },
        { id: "bad", name: "Bad", updatedAt: 2, plan: { walls: [] } },
      ]),
    );
    expect(listBoards().map((b) => b.id)).toEqual(["ok"]);
  });
});
