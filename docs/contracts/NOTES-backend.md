# Backend notes

- `api/node-shims.d.ts`: minimal Node type declarations. `@types/node` is not in
  package.json and tsconfig/package.json are out of write scope, so the shim
  covers only the Node APIs used by `api/` and `scripts/`. Add `@types/node`
  (and drop the shim) when package.json is next edited.
- Turnstile: `AnalyzeRequestSchema` has no `turnstileToken` field (zod strips
  unknown keys), so `handleAnalyze` reads the token from the raw parsed body
  before schema validation, and only when `TURNSTILE_SECRET_KEY` is set.
- Rate limits: fixed one-hour window per IP and a UTC-date daily counter;
  first `limit`/`cap` requests pass, subsequent ones get a degraded 200.
  `__resetLimits()` is exported for tests.
