import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAnalyze } from "../../api/analyze";
import { createRectangleRoom } from "@/engine/roomPresets";
import type { AnalyzeRequest, FengShuiReport } from "@/types/room";
import { body, llmEnv, makeRequest, mockLlm, mockTurnstile, resetAnalyzeEnv } from "./apiHelpers";

beforeEach(resetAnalyzeEnv);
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