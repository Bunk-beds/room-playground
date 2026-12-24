import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAnalyze, __resetLimits } from "../../api/analyze";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { AnalyzeRequest, FengShuiReport } from "@/types/room";

function makeRequest(overrides: Partial<AnalyzeRequest> = {}): AnalyzeRequest {
  return {
    plan: {
      schemaVersion: 1,
      unitsDisplay: "cm",
      walls: [
        { wallId: "w1", startMm: { x: 0, y: 0 }, endMm: { x: 4000, y: 0 } },
        { wallId: "w2", startMm: { x: 4000, y: 0 }, endMm: { x: 4000, y: 3000 } },
        { wallId: "w3", startMm: { x: 4000, y: 3000 }, endMm: { x: 0, y: 3000 } },
        { wallId: "w4", startMm: { x: 0, y: 3000 }, endMm: { x: 0, y: 0 } },
      ],
      architecturalElements: [
        {
          id: "door1", type: "door", wallId: "w1", offsetMm: 500, widthMm: 900,
          doorType: "hinged", isPrimaryEntry: true, swingDirection: "inward", hingeSide: "left",
        },
      ],
      furniture: [
        {
          instanceId: "inst-1", catalogId: "ikea:bed-1", label: "Bed",
          category: "bed", layer: "obstacle", xMm: 1000, yMm: 1000,
          widthMm: 1600, depthMm: 2000, rotationDeg: 0, frontClearanceMm: 0,
        },
      ],
      context: { occupants: 2, roomType: "bedroom", style: "Scandinavian", notes: "" },
    },
    deterministic: { engineVersion: "test/1.0", ergonomics: 20, formSchool: 15, findings: [] },
    ...overrides,
  };
}

const body = (req: AnalyzeRequest) => JSON.stringify(req);

const llmEnv = () => {
  process.env.LLM_API_URL = "http://localhost:9999/v1";
  process.env.LLM_API_KEY = "test";
  process.env.LLM_MODEL = "test-model";
};

function mockLlm(content: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }),
  })));
}

function mockTurnstile(turnstileSuccess: boolean, llmContent: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown) => {
      if (String(url).includes("challenges.cloudflare.com")) {
        return { ok: true, json: async () => ({ success: turnstileSuccess }) };
      }
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { content: JSON.stringify(llmContent) } }] }),
      };
    }),
  );
}

beforeEach(() => {
  __resetLimits();
  delete process.env.LLM_API_URL;
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_MODEL;
  delete process.env.TURNSTILE_SECRET_KEY;
  delete process.env.IP_RATE_LIMIT_PER_HOUR;
  delete process.env.DAILY_ANALYZE_BUDGET_CAP;
});
afterEach(() => vi.unstubAllGlobals());

describe("method handling", () => {
  it("returns 405 for non-POST methods", async () => {
    const res = await handleAnalyze({ method: "GET", bodyText: body(makeRequest()) });
    expect(res.status).toBe(405);
    expect((res.json as { error: string }).error).toBe("method not allowed");
  });

  it("returns 405 for PUT and DELETE", async () => {
    for (const method of ["PUT", "DELETE", "PATCH"]) {
      expect((await handleAnalyze({ method, bodyText: body(makeRequest()) })).status).toBe(405);
    }
  });
});

describe("turnstile edge paths", () => {
  it("returns 400 when siteverify reports success:false", async () => {
    process.env.TURNSTILE_SECRET_KEY = "x";
    mockTurnstile(false, {});
    const req = { ...makeRequest(), turnstileToken: "bad-token" };
    const res = await handleAnalyze({ method: "POST", bodyText: body(req), ip: "edge-1" });
    expect(res.status).toBe(400);
    expect((res.json as { error: string }).error).toBe("turnstile verification failed");
  });

  it("handles a siteverify fetch rejection as verification failure (400)", async () => {
    process.env.TURNSTILE_SECRET_KEY = "x";
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));
    const req = { ...makeRequest(), turnstileToken: "some-token" };
    const res = await handleAnalyze({ method: "POST", bodyText: body(req), ip: "edge-2" });
    expect(res.status).toBe(400);
    expect((res.json as { error: string }).error).toBe("turnstile verification failed");
  });

  it("proceeds to the LLM when siteverify reports success:true", async () => {
    process.env.TURNSTILE_SECRET_KEY = "x";
    llmEnv();
    mockTurnstile(true, { visualBalanceAi: 6, zoningAi: 6, styleAlignmentAi: 6 });
    const req = { ...makeRequest(), turnstileToken: "good-token" };
    const res = await handleAnalyze({ method: "POST", bodyText: body(req), ip: "edge-3" });
    expect(res.status).toBe(200);
    expect((res.json as FengShuiReport).degraded).toBe(false);
  });
});

describe("rate-limit boundary", () => {
  it("allows exactly one full response per hour then degrades", async () => {
    llmEnv();
    process.env.IP_RATE_LIMIT_PER_HOUR = "1";
    mockLlm({ visualBalanceAi: 5, zoningAi: 5, styleAlignmentAi: 5 });
    const first = await handleAnalyze({ method: "POST", bodyText: body(makeRequest()), ip: "edge-rl-1" });
    expect(first.status).toBe(200);
    expect((first.json as FengShuiReport).degraded).toBe(false);
    const second = await handleAnalyze({ method: "POST", bodyText: body(makeRequest()), ip: "edge-rl-1" });
    expect(second.status).toBe(200);
    expect((second.json as FengShuiReport).degraded).toBe(true);
    expect((second.json as FengShuiReport).breakdown).toMatchObject({
      visualBalanceAi: 0, zoningAi: 0, styleAlignmentAi: 0,
    });
  });

  it("does not let one IP's over-limit affect another IP", async () => {
    llmEnv();
    process.env.IP_RATE_LIMIT_PER_HOUR = "1";
    mockLlm({ visualBalanceAi: 5, zoningAi: 5, styleAlignmentAi: 5 });
    await handleAnalyze({ method: "POST", bodyText: body(makeRequest()), ip: "edge-rl-a" });
    await handleAnalyze({ method: "POST", bodyText: body(makeRequest()), ip: "edge-rl-a" });
    const other = await handleAnalyze({ method: "POST", bodyText: body(makeRequest()), ip: "edge-rl-b" });
    expect((other.json as FengShuiReport).degraded).toBe(false);
  });
});

describe("schema hardening", () => {
  it("ignores unknown extra fields and still returns 200", async () => {
    const raw = {
      ...makeRequest(),
      turnstileToken: undefined,
      malicious: { drop: true },
      extraTopLevel: "nope",
    };
    const res = await handleAnalyze({ method: "POST", bodyText: JSON.stringify(raw), ip: "edge-4" });
    expect(res.status).toBe(200);
    expect((res.json as FengShuiReport).degraded).toBe(true);
  });

  it("returns 400 for malformed JSON bodies", async () => {
    const res = await handleAnalyze({ method: "POST", bodyText: "{definitely not json" });
    expect(res.status).toBe(400);
    expect((res.json as { error: string }).error).toBe("invalid JSON");
  });

  it("accepts a plan built from createRectangleRoom with extra furniture fields", async () => {
    const plan = createRectangleRoom();
    const req: AnalyzeRequest = { plan, deterministic: { engineVersion: "t", ergonomics: 25, formSchool: 10, findings: [] } };
    const res = await handleAnalyze({ method: "POST", bodyText: body(req), ip: "edge-5" });
    expect(res.status).toBe(200);
    expect((res.json as FengShuiReport).totalScore).toBe(35);
  });
});