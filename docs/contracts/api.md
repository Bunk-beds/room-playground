# API Contract — POST /api/analyze

Single source of truth for request/response shapes: `src/types/room.ts`
(`AnalyzeRequestSchema`, `FengShuiReportSchema`). Do not fork shapes elsewhere.

## Endpoint

`POST /api/analyze` — stateless. No cookies, no storage, no images.

### Request

JSON body, max `100 * 1024` bytes (`MAX_REQUEST_BODY_BYTES`):

```ts
{
  plan: RoomPlan,             // RoomPlanSchema-validated
  deterministic: {            // client-computed 0–70 core
    engineVersion: string,
    ergonomics: number,       // 0..35
    formSchool: number,       // 0..35
    findings: FengShuiFinding[]
  }
}
```

### Response — always HTTP 200 unless body/schema is invalid (400)

`FengShuiReport` per `FengShuiReportSchema`:

- Success: `degraded: false`, `totalScore = clamp(1, 100, ergonomics + formSchool + ai)` where ai = visualBalanceAi + zoningAi + styleAlignmentAi (0–30).
- LLM timeout (>12s), invalid LLM JSON, missing config, or budget cap exhausted:
  `degraded: true`, AI breakdown fields 0, `totalScore = clamp(1, 100, ergonomics + formSchool)`,
  findings/recommendations contain deterministic content only.

### Server responsibilities (api/analyze.ts)

1. Reject bodies > 100 KB and payloads failing `AnalyzeRequestSchema` → 400 `{ error }`.
2. Optional Turnstile verification (env `TURNSTILE_SECRET_KEY` unset → skip check; set → verify token from body field `turnstileToken?: string`).
3. Per-IP rate limit `IP_RATE_LIMIT_PER_HOUR` (default 10) and daily request circuit breaker `DAILY_ANALYZE_BUDGET_CAP` (default 200) — in-memory counters are fine for V1 dev; on exhaustion respond `degraded: true`.
4. Build prompt via `api/promptBuilder.ts` (canonical IDs, untrusted `notes`/custom `label` isolated in delimiters, 3×0–10 anchored rubric).
5. Call OpenAI-compatible chat completions (`LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`), `temperature: 0`, JSON response, 12s `AbortController` timeout, strict parse/validation of the LLM JSON (`{ visualBalanceAi, zoningAi, styleAlignmentAi, findings[], recommendations[] }`).
6. Clamp, merge deterministic findings with AI findings (`source: "ai"`), return report.

## Local dev

- Backend dev server: `npm run api:dev` → listens on **3001**, exposes `POST /api/analyze`.
- Vite dev server proxies `/api/*` → `http://localhost:3001` (already configured).
- Env: `.env.example` documents `LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`, `TURNSTILE_SECRET_KEY`, `DAILY_ANALYZE_BUDGET_CAP`, `IP_RATE_LIMIT_PER_HOUR`.