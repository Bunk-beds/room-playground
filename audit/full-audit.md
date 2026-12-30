# Room Playground — Full Audit (2026-12-30)

Consolidated by lead. Sources: w-audit-core (engine/state/types, verified by lead), w-audit-api (api/tests/infra, verified by lead), lead's own UI review of the 18 `full-ui-*.png` screenshots from w-audit-ui (worker died before writing its findings; **UI screenshots reviewed by lead**), lead live-app probe at 1440x900. Baseline on 59cca06: 210/210 unit, tsc clean, lint 0 errors; main now at 687d664 (AGENTS.md).

Every P0/P1 below has been fact-checked against `file:line`. Items ruled on by lead are marked **[RULED]**.

---

## A) BUGS

### P0 — NEW ITEM DROPS ON THE ROOM CENTROID AND OVERLAPS EVERYTHING
- **Where:** `src/App.tsx` `addCatalogItem` (~120), `addCustomItem` (~144), `duplicateItem` (~212) all place at `roomCentroid(plan)`.
- **Evidence:** two beds at (2000,1500) → overlap collision, 0 cm gap, score 28/100; even the first item eats door-swing ×2 + coffin ×2 (door is centered on the centroid row). Screenshot: `audit/audit-two-items.png`.
- **Fix:** `findFreeSpot(plan, w, d, layer)` in `placement.ts` — ring candidates around the centroid (250 mm steps), `clampPlacedFurniture` each, reject candidates overlapping obstacle furniture or door-swing/radiator/pillar zones (same zones `detectCollisions` uses); fallback centroid. Wire both add paths + duplicate. **[RULED: approve]**
- **Status:** worker `w-fix-freespot` dispatched on branch `task-40-freespot`.

### P1 — FINDINGS RENDER RAW INSTANCE IDs
- **Where:** `src/components/FengShuiPanel.tsx` FindingsList (~130): buttons show `f.affectedItemIds` directly (`fmya08t971`, `door-1`).
- **Evidence:** screenshot `full-ui-05-findings.png`; live probe text.
- **Fix:** labels via `plan.furniture` label lookup; architectural ids → "Window 1" / "Entry door" style; `onSelectItem(id)` unchanged; fallback "Item". **[RULED: approve]**
- **Status:** worker `w-fix-findings` dispatched on branch `task-41-findings`.

### P1 — DUPLICATE FINDINGS PER ITEM (a wall of text)
- **Where:** same FindingsList — one entry per item per rule.
- **Evidence:** two beds → "blocks a door swing" ×2, "coffin position" ×2, "headboard" ×2. Screenshot full-ui-05.
- **Fix:** collapse by `ruleId` at render, merge affected labels. **[RULED: approve]**
- **Status:** same worker (w-fix-findings).

### P1 — PROMPT INJECTION: style + deterministic.findings outside the untrusted block
- **Where:** `api/promptBuilder.ts:49-50`; `style` (80 chars) and `deterministic.findings` JSON printed before `<<<UNTRUSTED_USER_TEXT` (opens :51). Existing test only guards notes/labels.
- **Evidence:** probe — injected finding title appears before the marker. Verified by lead.
- **Fix:** move both inside the block; add unit tests for style + findings injection. **[RULED: approve]**

### P1 — LLM RESPONSE NOT SCHEMA-CAPPED
- **Where:** `api/analyze.ts:12-29` `LlmResponseSchema` has no `.max()`/`.min()`; final report never validated against `FengShuiReportSchema` before 200. Frontend casts `as FengShuiReport` unchecked (`FengShuiPanel.tsx:40`).
- **Evidence:** probe — oversized LLM output sails through and fails `safeParse`.
- **Fix:** mirror caps (title 200, explanation 1000, priority ≥1, action ≤500, targetItemIds ≤40) + parse merged report, fall back to degraded on failure. **[RULED: approve]**

### P1 — `roomCentroid` can be OUTSIDE a concave room
- **Where:** `src/engine/geometry.ts:177-184` vertex mean. C-shaped room → (5750,2500) outside → new item spawns in outside-room collision.
- **Fix:** covered by `findFreeSpot`; do NOT change roomCentroid (3D tilt pivot depends on it — `Room3DView.tsx:171`). **[RULED: covered]**

### P1 — 3D camera-persistence e2e red (test timing, not product)
- **Where:** `tests/e2e/3d-orbit.spec.ts:53` fixed 1500 ms wait; OrbitControls damping settles per-frame, headless 10-20 fps → residual 0.19-0.66 drift. Verified red on 59cca06 AND main. Snap-back path guarded by camRef restore (`Room3DView.tsx:177-183`).
- **Fix:** settle-poll on `__rpCam3d` (delta < 0.001, cap 5 s) before reads. Test fix only. **[RULED: accept diagnosis]**

### P2 — Coffin-position flags anywhere on the door axis room-wide
- **Where:** `src/engine/fengShuiRules.ts:206-215` `sideDist < len` (wall length). Bed 2 m from door → −8.
- **Fix:** cap `sideDist` at 1500 mm; unit test bed 2 m away NOT flagged, near-axis flagged. **[RULED: cap at 1500mm, tag heuristic]**

### P2 — Furniture xMm/yMm unbounded in schema
- **Where:** `src/types/room.ts:117-118` bare `z.number()`. 1e12 passes import/hash.
- **Fix:** bound e.g. ±100_000. **[RULED: approve]**

### P2 — Arrow-nudge floods the 50-entry undo stack
- **Where:** `src/App.tsx:256` `updateFurniture(..., true)` per keypress; `roomStore.ts` history push.
- **Fix:** coalesce nudges (history:false within 300 ms of a nudge, or push only on first of a burst). **[RULED: minimal coalesce]**

### P2 — UI issues (lead screenshot review of full-ui-*.png)
- **Tablet 820px:** right wall-length label ("300 cm") clipped at right edge; room squeezed below floating left rail. Screenshot `full-ui-20-tablet-home-light.png`. Fix: label inset/clamp inside canvas padding; fit pad respects rails.
- **SelectionBar title truncates** "MALM bed fra..." at 1440 with plenty of space (`full-ui-04-selection-bar.png`). Fix: widen/title tooltip; don't truncate when room.
- **Catalog sheet** shows 205 items; DOM count 205 — check open-sheet paint cost (perf P2). Screenshot `full-ui-02-catalog-sheet.png` (translucent, OK).
- **Toast stack duplicates** identical "Added MALM…" toasts over the entry swing; consider coalescing identical toasts + shorter duration.
- **Findings panel is a wall of text** → dedupe (P1 above).
- **3D view** (`full-ui-10-3d.png`): furniture dark against dark translucent walls at default camera; selection legibility/contrast worth a look. (3D audit worker died — fold into 3D pass.)

### P2 — API/infra (w-audit-api, unverified-by-run marked)
- Rate limiter in-memory, XFF-spoofable, `ipWindows` Map never evicts; over-limit traffic still burns the daily budget (`analyze.ts:63`), turnstile fetch has no timeout, NaN env disables limits. Fix the cheap ones: over-limit doesn't burn daily; turnstile timeout; `Number.isFinite` guards; `.env` loading via `tsx --env-file-if-exists=.env`.
- `vite.config.ts` untyped `test` key (TS2769) and excluded from tsconfig — minor.
- `server.ts` destroy-before-flush + no req error handler — unverified, low risk.
- Client-supplied deterministic scores trusted by server — fine for guidance; must fix before leaderboard (not now).
- `__rpCam3d` committed hook: **[RULED: allowed as e2e contract — list test hooks in AGENTS.md (`__rpPlan`, `__rpView`, `__rpCam3d`); debug-only hooks stay banned]**.

## B) PERF

- No hot-path traps: at schema max 40 items `detectCollisions` 0.146 ms, `evaluateRoomDeterministic` 2.69 ms per plan change; drags use local `liveTransform`, commit on dragend. Double `detectCollisions` (App memo + inside evaluate) — leave (YAGNI unless pain).
- Bundle: index 597.67 kB (gzip 182.27), lazy Room3DView 594.10 kB (gzip 150.49) — three only in lazy chunk. Vite warns >500 kB; auto-split fine, manualChunks skip.
- Catalog sheet 205 items render — measure open time; virtualize only if slow (>100 ms).

## C) UX/UI (screens reviewed by lead)

See P2 above: tablet wall label clipping, SelectionBar truncation, toast stack, findings wall, 3D contrast. Also: room-context + design panels are one long scroll; consider collapsing groups (impeccable pass later).

## D) FEATURES TO ADD (ranked; ties to user's earlier asks)

1. **Score-delta toast on commit** (reuse memoized eval + findings labels) — immediate feedback, game-like feel.
2. **Print / Save PDF** (ShareExportModal → print view from Konva toDataURL + title + dims; print stylesheet) — task-40-print paused, resume after batch-1.
3. **3D interaction polish** — selection readability, maybe rotate affordance hint.
4. **Room-type label** next to area label — deferred (clutter).
5. **Dimension snapping to catalog** — skipped earlier (no resize path).
6. **PDF export / more presets (L-shape exists, open plan + studio shipped)** — low priority.

## E) PONYTAIL CUTS (ranked)

1. Merge 3 duplicate point-to-segment impls (geometry/placement/measure, ~30 lines) + `rotatePoint` reuse; `roomStore` inline modulo → `normalizeDeg`; dup rad helper (from w-audit-core).
2. `analyze.ts:175` redundant spread; `mockLlm`/`mockTurnstile` dup in apiHelpers (from w-audit-api).
3. `api/` otherwise lean; repo hygiene good (audit 2 already trimmed).

## F) WORK PLAN (batches; Qwen 4 workers only, max 4 concurrent, each own worktree; DoD from AGENTS.md in every prompt; non-author review before merge)

- **A1** `findFreeSpot` + add/duplicate wiring + unit tests + two-item e2e — branch `task-40-freespot`, worker `w-fix-freespot` (running).
- **A2** findings labels + collapse-by-ruleId + helper test + e2e no-raw-id assertion — branch `task-41-findings`, worker `w-fix-findings` (running).
- **A3** coffin sideDist cap 1500 + schema bounds ±100_000 + nudge history coalesce + unit tests.
- **A4** prompt injection move + response schema caps + cheap API P2s (.env load, turnstile timeout, over-limit daily, NaN guards) + tests.
- **A5** 3d-orbit settle-poll test fix + AGENTS.md test-hooks list.
- **A6** `npm run ci` script (tsc + lint + vitest + build).
- **A7** UI fixes from C (tablet label clamp, SelectionBar title width, toast coalesce, findings panel already A2).
- **A8** ponytail cleanups (E1/E2).
- **A9** resume print export (task-40-print) + score-delta toast (D1).

Each task: Qwen 4 worker, own worktree/branch, gates in worktree, evidence packet to lead (diff stat + exact gate output + screenshot path for UI), lead or fresh non-author reviewer verifies, merge one at a time with full gate between merges, TODO.md updated in same commit, board task completed, worktree/branch removed.
