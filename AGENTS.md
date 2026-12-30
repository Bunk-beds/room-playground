# Room Playground — Quality Constitution

> Every agent working on this repo reads this first, on every session. It is the
> append-only record of locked decisions and the non-negotiable review rules.
> `TODO.md` is the living state; this file is the law.

## Locked decisions (append-only — never re-litigate without the user)

- Furniture dimensions are **read-only** (no edge-resize handles, no W×D inputs in SelectionBar). The `96 × 207` external frame size is correct; catalog names use mattress size.
- Findings show **item labels**, never raw instance IDs (affectedItemIds stay machine-readable behind the scenes).
- Plain vertex drag **moves the vertex**; the orthogonal bay cut is opt-in via the left-rail "Extend wall" toggle.
- 3D drag: plain drag **moves**; **Shift-drag or Alt-drag** rotates. Never rotate on plain drag.
- Camera in 3D persists across selection/plan edits; only "Reset camera" re-frames.
- Skirting thickness lives in `design.skirtingMm` (0–50, default 15) and drives placement stop-distance, 2D strip width, 3D trim.
- Floor slope = slanted house (furniture tilts with the floor), NOT drainage.
- The top 2D/3D nav control is a segmented 2D/3D toggle; Share/Export lives in the nav; right rail = Undo/Redo only.
- No new dependencies without the user's explicit go-ahead.
- No PII/secrets committed; `.env` and caches stay gitignored.

## Non-negotiables

1. **Typecheck, lint, unit tests, e2e (UI changes) and production build must all pass** before a task is "done". Report the exact commands + output.
2. **Fixes ship a runnable check** that fails on the old code (red test first for bugs).
3. **No debug hooks committed** — `window.__rpDbg`-style instrumentation stays on branches and is removed before merge.
4. **Evidence, not claims** — diff stat, gate output, screenshot path for UI. A claim is verified by a non-author.
5. **Trust boundaries validated** (zod or equivalent) — API body/JSON/schema, share-hash decode, JSON import, board localStorage, catalog.
6. **Inputs validated at the boundary**, never trust user text.
7. **A red test on main is P0** — no calling it flaky without a root cause.
8. **No `git add -A` in a dirty worktree** — stage explicit paths; a shared `node_modules` symlink or cache must never enter a commit.
9. **Worktree servers use their own port/cache** — never let two Vite dev servers share `.vite` (the "Invalid hook call" corruption). `.worktrees` stays watch-ignored.
10. **Commit messages** describe *why*, not "wip". No em dashes in user-facing copy; comment hygiene per `antislop-code`.

## Architecture rule

New behaviour goes into a **tested pure function first** (`src/engine/` or equivalent); components only wire it.
No business logic trapped in a 1000-line component. If a bug keeps reappearing in new forms in a big
component, extract the logic instead of patching the symptom. Pure modules (`engine/`, `types/`,
`api/`) carry the unit tests and the 85% coverage gate.

## Definition of Done (every merge)

- [ ] Gates pass in the **merged tree** (tsc, lint 0 errors, vitest, playwright if UI, build)
- [ ] Non-author review of the diff (`ponytail-review` + `antislop-code`/`antislop-ui` + bug list)
- [ ] `TODO.md` updated in the same commit (Done / In progress / Backlog)
- [ ] Board task completed; worktree + branch removed
- [ ] Screenshots (UI) preserved in gitignored `audit/`; findings markdown committed
- [ ] Pushed to origin only after the gate is green (`git ls-remote` verified)

## Review protocol

- **Author ≠ reviewer, always.** A different agent reviews every diff before merge.
- Reviewer re-runs the gates in the merged tree and reads the diff — never accept the author's summary.
- UI changes: reviewer inspects a screenshot with `read_image`; the orchestrator/lead has the eyes.
- One retry cap per task; then the lead does it.
- Merges happen one at a time with a full gate between merges.
- Whole-repo audit every ~5 features (`ponytail-audit` + `impeccable` on UI): fresh-eyes findings, not code.
- Decisions that change a locked item are appended here and to `TODO.md` immediately.

## Commands

```sh
npx tsc --noEmit            # typecheck
npm run lint                # eslint (0 errors required)
npx vitest run              # unit tests (includes 85% coverage gate on engine+api)
npx playwright test         # e2e (PLAYWRIGHT_BROWSERS_PATH=$PWD/.pw-browsers)
npm run build               # production build
```
