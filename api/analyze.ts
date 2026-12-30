import { z } from "zod";
import {
  AnalyzeRequestSchema,
  FengShuiReportSchema,
  MAX_REQUEST_BODY_BYTES,
  type AnalyzeRequest,
  type FengShuiReport,
} from "@/types/room";
import { buildAnalyzePrompt } from "./promptBuilder";

import { clamp } from "@/engine/geometry";

// Caps mirror FengShuiFindingSchema / FengShuiRecommendationSchema so an
// oversized LLM reply can never reach the client unclamped.
const LlmFindingSchema = z.object({
  severity: z.enum(["critical", "warning", "positive"]),
  title: z.string().max(200),
  explanation: z.string().max(1000),
  targetItemIds: z.array(z.string()).max(40),
});
const LlmRecommendationSchema = z.object({
  priority: z.number().int().min(1),
  action: z.string().max(500),
  targetItemIds: z.array(z.string()).max(40),
});
const LlmResponseSchema = z.object({
  visualBalanceAi: z.number().int().min(0).max(10),
  zoningAi: z.number().int().min(0).max(10),
  styleAlignmentAi: z.number().int().min(0).max(10),
  findings: z.array(LlmFindingSchema).max(10).optional(),
  recommendations: z.array(LlmRecommendationSchema).max(20).optional(),
});

const ipWindows = new Map<string, { count: number; windowStart: number }>();
let dailyCounter: { date: string; count: number } | null = null;

export function __resetLimits(): void {
  ipWindows.clear();
  dailyCounter = null;
}

function degradedReport(req: AnalyzeRequest): FengShuiReport {
  const { ergonomics, formSchool, findings } = req.deterministic;
  return {
    engineVersion: "analyze-api/1.0",
    degraded: true,
    totalScore: clamp(ergonomics + formSchool, 1, 100),
    breakdown: { ergonomics, formSchool, visualBalanceAi: 0, zoningAi: 0, styleAlignmentAi: 0 },
    findings,
    recommendations: [],
  };
}

function envNumber(name: string, fallback: number): number {
  // Number("") is 0 and finite, so an empty env var must fall back, not lock out.
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function overLimit(ip: string): boolean {
  const now = Date.now();
  const entry = ipWindows.get(ip);
  const fresh = !entry || now - entry.windowStart >= 3600_000;
  const today = new Date().toISOString().slice(0, 10);
  const dailyCount = dailyCounter?.date === today ? dailyCounter.count : 0;
  // Check before charging: an over-limit request must not burn the shared
  // daily budget, or one flooded IP could degrade every other client.
  if ((fresh ? 0 : entry!.count) >= envNumber("IP_RATE_LIMIT_PER_HOUR", 10) ||
      dailyCount >= envNumber("DAILY_ANALYZE_BUDGET_CAP", 200)) return true;
  if (fresh) ipWindows.set(ip, { count: 1, windowStart: now });
  else entry!.count += 1;
  if (!dailyCounter || dailyCounter.date !== today) dailyCounter = { date: today, count: 0 };
  dailyCounter.count += 1;
  return false;
}

async function verifyTurnstile(token: unknown): Promise<boolean> {
  if (typeof token !== "string" || !token) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } finally {
    clearTimeout(timer);
  }
}

async function callLlm(req: AnalyzeRequest): Promise<z.infer<typeof LlmResponseSchema> | null> {
  const url = process.env.LLM_API_URL;
  const key = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;
  if (!url || !key || !model) return null;
  const { system, user } = buildAnalyzePrompt(req.plan, req.deterministic);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;
    const parsed = LlmResponseSchema.safeParse(JSON.parse(content));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function handleAnalyze(req: {
  method: string;
  bodyText: string;
  ip?: string;
}): Promise<{ status: number; json: unknown }> {
  let parsed: AnalyzeRequest | null = null;
  try {
    if (req.method !== "POST") return { status: 405, json: { error: "method not allowed" } };
    if (Buffer.byteLength(req.bodyText, "utf8") > MAX_REQUEST_BODY_BYTES)
      return { status: 400, json: { error: "request body too large" } };

    let raw: unknown;
    try {
      raw = JSON.parse(req.bodyText);
    } catch {
      return { status: 400, json: { error: "invalid JSON" } };
    }
    const validated = AnalyzeRequestSchema.safeParse(raw);
    if (!validated.success)
      return { status: 400, json: { error: validated.error.issues[0]?.message ?? "invalid request" } };
    parsed = validated.data;

    if (process.env.TURNSTILE_SECRET_KEY) {
      const token = (raw as { turnstileToken?: unknown }).turnstileToken;
      if (!(await verifyTurnstile(token).catch(() => false)))
        return { status: 400, json: { error: "turnstile verification failed" } };
    }

    if (overLimit(req.ip ?? "unknown")) return { status: 200, json: degradedReport(parsed) };

    const llm = await callLlm(parsed);
    if (!llm) return { status: 200, json: degradedReport(parsed) };

    const { ergonomics, formSchool, findings } = parsed.deterministic;
    const ai = llm.visualBalanceAi + llm.zoningAi + llm.styleAlignmentAi;
    const merged: FengShuiReport = {
      engineVersion: "analyze-api/1.0",
      degraded: false,
      totalScore: clamp(ergonomics + formSchool + ai, 1, 100),
      breakdown: {
        ergonomics,
        formSchool,
        visualBalanceAi: llm.visualBalanceAi,
        zoningAi: llm.zoningAi,
        styleAlignmentAi: llm.styleAlignmentAi,
      },
      findings: [
        ...findings,
        ...(llm.findings ?? []).map((f) => ({
          ruleId: `ai.${f.severity}`,
          source: "ai" as const,
          severity: f.severity,
          title: f.title,
          explanation: f.explanation,
          affectedItemIds: f.targetItemIds,
        })),
      ].slice(0, 100), // FengShuiReportSchema caps findings at 100; never degrade a valid reply over the merge
      recommendations: [...(llm.recommendations ?? [])].sort((a, b) => a.priority - b.priority),
    };
    // Last trust-boundary check: only a schema-valid report reaches the client.
    const report = FengShuiReportSchema.safeParse(merged);
    return report.success
      ? { status: 200, json: report.data }
      : { status: 200, json: degradedReport(parsed) };
  } catch {
    return parsed
      ? { status: 200, json: degradedReport(parsed) }
      : { status: 500, json: { error: "internal error" } };
  }
}
