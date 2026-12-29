import { vi } from "vitest";
import { __resetLimits } from "../../api/analyze";
import type { AnalyzeRequest } from "@/types/room";

/** Shared AnalyzeRequest factory for the analyze api tests. */
export function makeRequest(overrides: Partial<AnalyzeRequest> = {}): AnalyzeRequest {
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

export const body = (req: AnalyzeRequest) => JSON.stringify(req);

/** Point the LLM env at the mock; tests still control fetch via mockLlm. */
export function llmEnv() {
  process.env.LLM_API_URL = "http://localhost:9999/v1";
  process.env.LLM_API_KEY = "test";
  process.env.LLM_MODEL = "test-model";
}

export function mockLlm(content: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ choices: [{ message: { content: typeof content === "string" ? content : JSON.stringify(content) } }] }),
  })));
}

export function mockTurnstile(turnstileSuccess: boolean, llmContent: unknown) {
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

/** Fresh limits and no LLM/turnstile env; call from beforeEach. */
export function resetAnalyzeEnv() {
  __resetLimits();
  delete process.env.LLM_API_URL;
  delete process.env.LLM_API_KEY;
  delete process.env.LLM_MODEL;
  delete process.env.TURNSTILE_SECRET_KEY;
  delete process.env.IP_RATE_LIMIT_PER_HOUR;
  delete process.env.DAILY_ANALYZE_BUDGET_CAP;
}