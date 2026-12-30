# Room Playground — Project State & TODO

> **Living document.** Update it on every merge (move items from Backlog → In progress → Done).
> New agent picking this up? Read this file first, then `git log --oneline -10`, then the team task board.
> Design decisions below are locked unless the user changes them — don't re-litigate.

**Last updated:** 2026-12-29 · **main:** see `git log` (living doc — SHAs drift)

---

## Done (merged on main)

- **Core planner**: Konva canvas, pan/zoom/fit, drag furniture, snap grid (50mm), wall editing (click length label to edit, drag vertices, double-click to split, remove-vertex merge), orthogonal length resize, wall-loop self-heal on load, <300mm wall guards.
- **Catalog**: 205 curated items (4 retailers), search/category/retailer/size filters, SVG thumbnails, custom furniture modal.
- **Engine**: deterministic Feng Shui + ergonomics scoring (labels, never raw IDs), collision detection (walls/overlap/door-swing/radiator/pillar), gap measures to walls & neighbours, magnetic wall-flush + item-alignment snapping with guide lines.
- **Pedal-style shell**: top nav w/ editable board title, floating rails, "+ Add furniture" sheet, My Boards (localStorage named boards), zoom-aware scale bar, toasts, undo/redo (50 steps), light/dark themes.
- **Elements UI**: ElementsPanel (add/edit/delete doors, windows, radiators, pillars; wall/offset/width/door-type/swing/hinge/primary), SelectionBar (read-only dims, rotate ±15/±90, duplicate, delete), 44px coarse-pointer touch targets.
- **Sims-style manipulation (task-6)**: drag doors/windows/radiators along walls with end-handle resize, free-drag pillars, click-to-select floating inspector, furniture on-canvas rotate (15° magnetic snap), pure helpers in `src/engine/elementEdit.ts` (14 unit tests).
- **UX directive (task-16, f58022b)**: fixed real-world furniture dims — furniture edge-resize handles and SelectionBar W×D inputs removed (read-only "96 cm × 207 cm" text; wall element handles kept), unmissable ↻ rotation badge (solid disc, grab/grabbing cursors, upright live angle readout, welded to item during drag); task-17 adds 1°-precise control: editable angle input in SelectionBar (arrows ±1°, Shift+arrows ±15°, Enter/blur commit, normalized 0–359) and Shift-held badge drag bypasses the magnetic snap.
- **3D materials follow-ups (task-18, be8e97d)**: tinted glass = dark olive `0x2f5245` @0.88 vs frosted = milky `0xeef2f2` @0.95 (panes moved to z=0.05 proud of the wall face — root cause of invisible glass), bold wood planks + 24 grain strokes + staggered butt joints, Room3DView theme-palette fallback when `design` absent (mirrors task-10's RoomCanvas contract).
- **Game-style drag rotation (2D)** (backlog #2, delivered by tasks 16+17): ↻ badge grab-and-rotate with 15° magnetic snap, upright live angle readout, 1°-precise angle input, Shift-drag snap bypass.
- **Placement constraints (task-19, 49a9c4e)**: rotation-aware clamp inside the room polygon on drag-commit (live drag keeps the unclamped ghost), stop at the skirting face (default 15mm, `DEFAULT_SKIRTING_MM`), rugs + mirrors exempt; pure helpers `src/engine/placement.ts` + 10 unit tests.
- **Site-load hardening (570dcf9)**: vite `strictPort` + host + watch-ignore worktrees + preview proxy :4173→:3001; React ErrorBoundary in main.tsx (recoverable fallback + Reload); WebGL try/catch in Room3DView with clean fallback message.
- **Ponytail audit cleanup** (merged): #4 wallLengthMm imported from wallEdit instead of 2 local defs + 3 inline hypot copies; #3 dead `saveDraftToLocalStorage`/`loadDraftFromLocalStorage` pair + App first-run fallback read + dead tests removed (boards autosave is the only storage path; first run = fresh rectangle room); #2 shared `farthestEdgeMidpoint` + `doorWallPoint` helpers in fengShuiRules; #5 speculative `manualChunks` dropped (Rollup auto-split; three chunk still lazy); #1 four snap loops collapsed into one axis-generic `bestSnap` helper (differential-fuzz verified vs original).
- **3D**: lazy-loaded Three.js view — OrbitControls camera, ceiling slider, reset camera, raycasted furniture drag-to-move committing to 2D plan, real heights.
- **Design track (V1)**: `plan.design` schema (wall color/pattern/accent wall+color, floor color/pattern, window frame/glass/mullions, door color), backward-compatible (`.optional()` + per-field defaults), DesignPanel UI, 2D canvas colors, 3D procedural materials (stripe/dot/panel walls, wood/tile/concrete floors, glass styles), dark-mode theme-palette fallback for untouched plans.
- **UI overhaul (task-21, 61047ef)**: architectural-drafting-studio look — warm paper palette + single teal accent, translucent blurred floating rails, 48px nav with joined-pill segmented 2D/3D control and Share/Export moved into nav (right rail = Undo/Redo), inspector as collapsible spec-titled cards (Room Context / Design & Materials / Doors & Windows / Layout Score), tabular-nums dimensions/angles/scores, SelectionBar danger-hover Delete; all aria-labels and e2e selectors preserved.
- **Gap-measure pill polish (task-22, 16a3bfa)**: dimension labels dead-center in the pill (Konva Text width/height/align/verticalAlign), compact pill geometry, 1.5-screen-px crisp stroke at any zoom, theme-aware fill — verified light+dark via read_image.
- **3D orbit drag fix (task-20, 181342e)**: furniture grab no longer kills the drag (select deferred to pointerup — selecting mid-press rebuilt the scene and dropped `dragging`); capture-phase hit test on the host disables OrbitControls before its bubble-phase listener starts a rotate; pointercancel resets enabled. Permanent e2e `tests/e2e/3d-orbit.spec.ts` (empty-space orbit + orbit-after-furniture-grab, pixel-diff).
- **Game-style drag rotation (3D)** (backlog #1, task-23, 620215e): horizontal drag on an already-selected furniture item yaws it live in Room3DView, integer rotationDeg (0-359) committed on release via `onRotateCommit` → `updateFurniture`; unselected items keep drag-to-move; no commit when the rounded angle is unchanged. Permanent e2e `tests/e2e/3d-rotate.spec.ts`.
- **Skirting thickness setting** (backlog #2, task-24, c3d1214): `design.skirtingMm` (int 0–50, default 15) in DesignSchema; DesignPanel slider with mm readout; drag-commit placement stop distance reads the setting (`clampPlacedFurniture(..., design.skirtingMm)`); 2D skirting strip (was hardcoded 80mm) and new 3D wall-base trim both read it and hide at <1mm. +3 unit tests (default/bounds/reject).
- **Floor slope UI + 3D rendering** (backlog #3 UI half, task-26, 0a879d4): `design.floorSlopeDeg` (0–15, step 0.5) + `floorSlopeAxis` (x/y) in DesignSchema; DesignPanel slider + axis chips (chips only when slope > 0); Room3DView tilts the floor group about the room centroid (world Z for x-axis descent, world X for y-axis; x-axis perp-axis bug fixed in 50c9431), furniture stands on the tilted plane (rugs/mirrors stay flat), 3D skirting hidden when slope > 0. 2D stays top-down.
- **Floor slope engine math** (backlog #3 engine half, task-25, 6127d1b): `src/engine/slope.ts` (slopeRad, descentUnit, roomCentroidMm, floorDropMm, slopeOverhangMm, floorSlopeOf, silhouetteCorners); `clampPlacedFurniture`/`stopAtWall` take an optional design and clamp against the tilted top-edge silhouette (top edge = height·sin(s) downhill overhang), so tall furniture clears downhill walls; 2D drag-commit passes the design. 17 new unit tests (200 total).
- **Draw-wall tool** (backlog draw-wall, task-27, 9c63c29): dragging a vertex outward cuts an orthogonal bay — corner vertices get a 2-leg staircase (incoming-wall axis first), mid-wall (split) vertices a 3-leg rectangular bump; inside/small/degenerate drags fall back to plain vertex moves; bounds + outside-polygon guards; `extendVertexBay` in wallEdit.ts + 8 unit tests. NOTE: auto-bay on plain vertex drag was user-reported as confusing (phantom "balls"); it moves behind the explicit left-rail toggle below.
- **Align to wall** (extras wave 1, task-28, f03de88): SelectionBar button; `nearestWall` (placement.ts) + existing `stopAtWall` at the design skirting distance, committed through `updateFurniture`.
- **Room area label** (extras wave 1, task-29, 150c344): subtle "12.0 m²"-style Text inside the top-left corner of the 2D canvas; `formatArea` in units.ts is the single source of truth shared with the nav stats.
- **Ponytail audit 2, batch C** (task-35, 231f01e): wall-unit/interior-normal/room-polygon math exported from geometry.ts and reused in placement/fengShuiRules/RoomCanvas/Room3DView; Room3DView slope pivot aligned to geometry.roomCentroid (3D heights now agree with the 2D placement clamp on non-rectangular rooms); resize handles mapped over start/end; shared wallLabelPosition and snapMm; snapFurniturePosition options hardcoded (50/90/60).
- **Ponytail audit 2, batch D** (task-36, 664092d): DesignPanel `RangeRow` for both sliders; App `duplicateItem` shared by Ctrl+D and SelectionBar; persistence `validateAndClose` (safeParse + closeWallLoop); ShareExportModal single memo; enum option consts in types/room.ts consumed by the Zod schemas and the chips/room-type list (mullions and retailers skipped: not pure enums).
- **Extend wall toggle** (user bug, task-30, merge after c6ab814): vertex drag no longer auto-cuts bays — plain drag is `moveVertex` only; the orthogonal bay cut is opt-in via the left-rail "Extend wall" toggle (aria-pressed, tooltip), gated in RoomCanvas `extendOnDrag`. 2 e2e specs cover both modes.
- **Room presets** (extras wave 2, task-10): `open_plan` (6000×4500 rectangle with a pass-through `doorType: "opening"` on the right wall) and `studio` (4500×6000 rectangle with entry door + window) in roomPresets.ts, registered in ROOM_PRESETS and the Room shape preset select; schema-validated and covered by unit tests. Dimension snapping to catalogue sizes was skipped: furniture dimensions are read-only (no resize path exists since the UX directive), so the helper would have had no callers (ponytail YAGNI).
- **Canvas ghost-trail fix (Chrome on Linux)**: Chromium's GPU-backed 2D canvas can stop clearing between frames on Linux (stale pixels pile up as vertex-circle trails when zooming/dragging). RoomCanvas now swaps its Konva scene canvas to a CPU-backed `SceneCanvas({ willReadFrequently: true })` on Linux (non-Android) in a mount effect; other platforms keep the GPU path. Verified in Chromium at DPR1/DPR2/1.5: 217 unit, 30 e2e, screenshot clean.
- **3D interaction fix**: dragging any furniture now always moves it; rotation is an explicit modifier — Shift-drag or Alt-drag on the item yaws it (hint text updated). Permanent e2e `3d-rotate.spec.ts` now asserts shift-drag rotates and plain drag moves without changing rotation. Also blocks Safari/macOS `gesturestart`/`gesturechange` pinch page-zoom over the canvas (items "getting really big" on MacBook).
- **3D camera persistence**: selecting an item / editing the plan no longer snaps the 3D camera back to the default view — camera position + orbit target are saved in a ref across scene rebuilds and restored; only the Reset camera button re-frames. New e2e in `3d-orbit.spec.ts` (orbit → select → camera drift < 0.05); `__rpCam3d` hook for tests.
- **Ponytail audit 2, batch A** (task-34, 1f5f2e5): shared test helpers — `tests/unit/helpers.ts` makeItem, `tests/unit/apiHelpers.ts` (makeRequest/mockLlm/mockTurnstile/env), `tests/e2e/helpers.ts` (mmToScreen/addCatalogItem/wallCount/furniture getters); net -170 test lines. Single-consumer or deliberately-different harness code left in place.
- **Ponytail audit 2, batch B** (task-33, e95145d): the canvas floating element inspector is gone; ElementsPanel is the single element editor and is now selection-parity with the canvas (controlled `selectedId`/`onSelect`), covered by `tests/e2e/element-inspector.spec.ts`.
- **Tests**: 210 unit (17 files, ≥85% coverage gate on engine+api), 32 Playwright e2e (desktop+tablet touch, CUJ 1–3, boards, catalog, touch targets, 3D orbit, 3D drag-rotate, element selection parity), lint 0 errors, tsc clean.
- **Repo hygiene**: vendor code-splitting via Rollup auto-split (manualChunks removed in audit #5; three chunk still lazy), ponytail audits run twice, deps trimmed (@flatten-js/core and @testing-library/react removed).
- **Ponytail audit 2 cleanup batch** (task-39, 2078ae2): shared `clamp` in geometry.ts replaces four hand-rolled clamps (fengShuiRules, api/analyze, ElementsPanel, designTextures byte-clamp); `export` dropped on internal-only symbols (SnapResult, RoomStoreState, WallSpan, CollisionKind, segmentsIntersect, wallById, ENGINE_VERSION, sideClearanceMm, canonicalId, FurnitureShapeProps, named Room3DView); dead files gone (tests/fixtures/catalog.json, tracked .api-dev.log/.vite-dev.log + `*.log` gitignore); stale vite.config entries removed (*.test.tsx glob, api/node-shims.d.ts coverage exclude); Room3DView now imports `normalizeDeg` from elementEdit and `slopeRad` from slope.ts. lz-string → CompressionStream stays REJECTED (lead: sync hash contract load-bearing at startup + e2e).

- **3D furniture models (task-37, 91a4c1a)**: procedural group models for all 11 categories in `src/engine/furnitureModels3d.ts` (bbox-fit, base y=0, front +z), Room3DView wired to groups with recursive raycast + selection emissive, unit tests for all 11 categories. 221 unit tests.

- **Batch-2 ponytail cleanups (A8, 87cb18e)**: three point-to-segment copies merged into one exported `closestOnSegment` in geometry.ts (degenerate-segment behavior verified identical); `nudgePushesHistory` moved to plain module `src/state/nudge.ts`, killing the react-refresh eslint-disable and both konva vi.mock stubs (A3 reviewer lane-A finding closed). Net -18 lines, 239 tests unchanged. rotatePoint cleanup skipped as already-done; one inline modulo left in roomStore.ts:108 (backlog note below).

- **Batch-2 api review gaps closed (A4b, 061ba12)**: Openings (user-controlled el ids/wallIds) moved inside the UNTRUSTED block + delimiter-limitation comment; LLM arrays capped (.max(10) findings / .max(20) recs) + merged findings sliced to the 100 cap so valid replies never degrade; envNumber trim/empty guard (empty .env value no longer locks out); PORT guarded 1-65535. 239 unit tests.

- **Batch-2 api hardening (A4, 8c90eb4)**: context.style + deterministic findings moved inside the UNTRUSTED_USER_TEXT block; LlmFinding/LlmRecommendation caps mirror FengShuiReport; merged report Zod-validated with degraded fallback; rate limits check-before-charge (over-limit requests no longer burn the daily budget; limit N now means N/hour inclusive); turnstile 12s AbortController timeout; NaN env guards; `api:dev` loads .env via tsx --env-file-if-exists. 236 unit tests.

- **Batch-2 engine fixes (A3, 78dbcff)**: coffin-position sideDist capped at 1500mm with "(heuristic)" tag; furniture xMm/yMm bounded ±100_000 (schema); arrow-nudge undo coalesced within 300ms so a held key cannot flush the 50-step stack (one undo reverts the whole burst). 231 unit tests, non-author review APPROVE.

- **3D legibility polish (A10, 7b87787)**: wall opacity 0.55 to 0.3 + ambient/directional light lift so pale catalog hexes read at the default camera in both themes; per-instance seeded color jitter (FNV-1a of instanceId, factor 0.96-1.04) so duplicates differ but survive scene rebuilds; bbox invariant + 15 unit tests on furnitureModels3d. 243 unit tests, non-author review APPROVE.

- **Print export + score-delta toast (A9, 6cda12f)**: Share/Export gains Print / Save PDF (Konva stage raster at 2x into a print-only document with title, area and W x D; print CSS hides the app out-of-flow so the canvas never collapses to 0x0); moving or rotating in 2D/3D toasts the ergonomics delta via pure scoreDeltaLabel; repeat print with an unchanged plan fires again via a request nonce. 247 unit tests, print/score-toast e2e included.
- **Skirting wall-gap indicator (W3-A, ac4b2f3 + c6451f0)**: pure `wallGapMm(plan, item)` (rotation-aware, skirting-face aware, clamped at 0); canvas pill "X from wall" under the selected item and a SelectionBar "wall gap: X" line, both hidden when flush (gap <= 1mm) or exempt (rug/mirror); App wiring included. 253 unit tests, wall-gap e2e covers flush / gap / exempt states.
- **2D drag-rotate UX (W3-C, 2cc919a)**: hover on the selected item's rotate badge shows a dashed degree ring + counter-rotated "Drag to rotate" hint (keyboard path via SelectionBar rotate buttons untouched); badge drag keeps the 15-deg magnetic snap and the live readout; ResizeObserver ignores 0x0 measurements (Konva zero-canvas crash class under parallel e2e load). 253 unit tests, rotate-badge e2e (grab cursor + snap-to-90).
- **Wall-gap pill retirement (W3-C2, 8b6b533)**: the raw distance pill now renders only for placement-exempt items (rug/mirror); for everything else the skirting-aware "X from wall" pill supersedes it (lead ruling). Obstacle-gap pill untouched.
- **3D walk-through mode (W3-B, be3ec21)**: "Walk" toggle drops the camera to 1.6m eye height; WASD/arrows move on the floor plane, drag-to-look (no pointer-lock, no deps); orbit camera saved on entry and restored exactly on exit; Reset camera ends walk and re-frames; __rpCam3d live in both modes. 3d-walk.spec e2e covers eye height, W movement, drag-look, exact restore, reset-ends-walk.





- **W3-E 3D collision feedback (1c70298)**: dragging furniture in 3D tints the item red and shows an "Overlaps <labels>" chip when the live footprint hits another obstacle or a door-swing/radiator/pillar zone; pure overlappingLabels() in engine/collisionFeedback.ts mirrors detectCollisions semantics; drop commit path unchanged. 262 unit tests.

## In progress

(none)

## Approved, awaiting merge

(none — task-10 and task-8 merged; origin sync push follows this commit)

## Backlog (priority order)

3. **Feature-rich extras (pick up as time allows)** *(waves 1-2 shipped: align-to-wall, area label, open plan + studio presets, print export; dim snapping skipped, no furniture resize path)*: remaining candidates = more presets (L-shaped already exists), room-type labels. Rotate-toast consistency gap: SelectionBar rotate buttons, R key and the 2D rotate handle change the score without a toast while 3D rotate toasts; wire or drop deliberately if the inconsistency bothers anyone.
4. **Backlog notes**: roomStore.ts:108 inline modulo → `normalizeDeg` from elementEdit (one-liner, fold into next state-touching merge); api/analyze.ts redundant spread + apiHelpers mock dedupe (from w-audit-api, deferred — api owner attention); A8 reviewer optional helper moves.; W3-A reviewer ceiling: wallGapMm ignores floor slope (measures base footprint while clamp uses the tilted silhouette — same ceiling in nearestWallGap); a zero-wall plan reports gap 0 which conflates "no walls" with flush; the canvas gap pill sits 120mm below the lowest corner and can overlap the bottom wall
5. **Ponytail-audit remainder**: DONE (cleanup batch, task-39). lz-string → CompressionStream stays REJECTED by lead (sync hash contract load-bearing at startup + e2e).

## Known trade-offs (won't fix unless asked)

- AI analyze runs in degraded mode without LLM keys (`.env`); rate limiter is in-memory (resets on cold start).
- Boards are localStorage-only (no cloud sync); `#plan=` URLs grow on furnished rooms.
- Konva chunk ~307KB; code-split already done, further splitting = diminishing returns.
- Selection bar may wrap to two lines at 1440 (A7 ruling, decided): the full item label takes precedence over the old one-line layout; Delete wraps to row 2, all controls stay visible and 44px-tappable. `touch-targets.spec.ts` asserts height < 130 instead of one line. Do not re-cap the title to fit one line.


## Quality workflow (see AGENTS.md — the constitution)

- Author ≠ reviewer on every diff (`ponytail-review` + `antislop-code`/`antislop-ui` + bug list); reviewer re-runs gates in the merged tree.
- Evidence, not claims: diff stat + exact gate output + screenshot path for UI. Red test before fix; a red test on main is P0.
- Locked decisions live in `AGENTS.md` (append-only). Small diffs (~4 files / ~300 lines max); no debug hooks on main; no `git add -A` in dirty worktrees.
- Fresh-eyes audit (`ponytail-audit` + `impeccable`) every ~5 features; P0/P1 before new features.

## Gates (run after every merge)

```sh
npx tsc --noEmit
npm run lint            # 0 errors required (1 known App.tsx warning OK)
npx vitest run          # all green
PLAYWRIGHT_BROWSERS_PATH="$PWD/.pw-browsers" npx playwright test
```

## Worker allocation rules (current)

- **Qwen 4** (`atomic/active`): ALL worker tasks — frontend pixel work, engine work, api, e2e, visual QA. Glimmer is no longer available; do not dispatch to colab-glimmer.
- Max 4 concurrent, one worktree + branch each, disjoint write scopes, lead reviews every diff before merge, one retry cap per task. Author is never the reviewer (AGENTS.md).
- Workers die silently: verify every commit yourself (git show --stat, read the diff, re-run gates in its worktree). Never trust a summary.
- **Keep this TODO.md updated on every merge.**
- Workflow breakages seen in wave 3 (do not rediscover): background servers do NOT survive between bash calls here, so build + vite preview + playwright must run in ONE shell invocation; `pkill -f` patterns containing the port string self-match the calling shell, so kill the preview by saved PID (or `fuser -k <port>/tcp`); throwaway playwright configs must be deleted before committing and never live in the main tree.
