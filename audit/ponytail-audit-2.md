# Ponytail audit 2 — room-playground @ 5975d71

Ranked biggest cut first. Over-engineering/complexity only; every item below was
checked against the current tree (grep/read). No source was modified.

delete: RoomCanvas's floating element inspector (154 lines) duplicates ElementsPanel's editor for wall/offset/width/door-type/swing/hinge; only ElementsPanel's "Primary entry" control is unique. Delete the floating inspector, keep the side-panel editor. [src/components/RoomCanvas.tsx]
shrink: five near-identical furniture `item()` factories across the unit tests. One shared `makeItem(overrides)` in tests/unit/helpers.ts. [tests/unit/geometry.test.ts, tests/unit/placement.test.ts, tests/unit/snap.test.ts, tests/unit/slope.test.ts, tests/unit/measure.test.ts]
shrink: analyzeApi/analyzeEdge/server tests each re-declare the same plan request, mockLlm, mockTurnstile and env setup; makeRequest also hand-builds createRectangleRoom. One shared fixture/helper module. [tests/unit/analyzeApi.test.ts, tests/unit/analyzeEdge.test.ts, tests/unit/server.test.ts]
delete: validateRoomPolygon and its private wallLen helper — no production caller, RoomWallSchema already enforces wall lengths; only its own tests call it. Delete both and their tests. [src/engine/geometry.ts, tests/unit/geometry.test.ts, tests/unit/roomPresets.test.ts]
shrink: e2e setup duplicated across specs — mmToScreen in two files, add-catalog-item in six, furniture getters in two. One tests/e2e/helpers.ts. [tests/e2e/*.spec.ts]
shrink: wall-unit/room-polygon/interior-normal math re-implemented in geometry, placement, fengShuiRules and RoomCanvas. Export the geometry helpers and reuse them instead. [src/engine/placement.ts, src/engine/fengShuiRules.ts, src/components/RoomCanvas.tsx, src/components/Room3DView.tsx]
shrink: RoomCanvas start/end element resize handles are two copies of the same Line + drag handlers (~40 lines). Map over ["start", "end"]. [src/components/RoomCanvas.tsx]
delete: slope.roomCentroidMm — exact duplicate of geometry.roomCentroid. Delete helper/test, use geometry.roomCentroid in floorDropMm. [src/engine/slope.ts, tests/unit/slope.test.ts]
delete: clampFurnitureDim plus MIN_FURNITURE_DIM_MM/MAX_FURNITURE_DIM_MM — no production caller (furniture resize was removed); only its own test uses it. Delete them and the test. [src/engine/elementEdit.ts, tests/unit/elementEdit.test.ts]
shrink: DesignPanel's two hand-inlined range sliders (skirting, floor slope) repeat the same label+input+readout markup. One RangeRow component. [src/components/DesignPanel.tsx]
shrink: Room3DView re-implements normalizeDeg, slopeRad and descent-axis drop math instead of importing elementEdit.normalizeDeg and slope.ts. Use the existing helpers. [src/components/Room3DView.tsx]
shrink: App duplicates the duplicate-item logic in the Ctrl+D handler and SelectionBar.onDuplicate. One duplicateItem helper for both. [src/App.tsx]
delete: floorSlopeOf — only its own test imports it; the "UI consumers" comment has no consumers. Delete helper and test. [src/engine/slope.ts, tests/unit/slope.test.ts]
shrink: option lists hardcoded to mirror Zod enums — DesignPanel patterns/glass/mullions/axis, RoomContextPanel room types, CatalogSidebar retailers, and the two CATEGORIES aliases. Derive them from schema.options. [src/components/DesignPanel.tsx, src/components/RoomContextPanel.tsx, src/components/CatalogSidebar.tsx, src/components/CustomFurnitureModal.tsx]
yagni: snapFurniturePosition's gridMm/wallThresholdMm/alignThresholdMm options — no caller passes them (only snapEnabled). Hardcode 50/90/60 and take a boolean. [src/engine/snap.ts]
shrink: sideClearanceMm computes leftMm/rightMm/result object but its only caller reads minSideMm. Return just the minimum clearance. [src/engine/fengShuiRules.ts]
shrink: wall-label mid/dir/dl math duplicated between editLabelPos and the wall-label render. One wallLabelPosition helper. [src/components/RoomCanvas.tsx]
shrink: safeParse + closeWallLoop repeated in parsePlanJson and readBoards. One validateAndClose helper. [src/state/persistence.ts]
shrink: four hand-rolled clamp lambdas — fengShuiRules, api/analyze, ElementsPanel, designTextures. One shared clamp. [src/engine/fengShuiRules.ts, api/analyze.ts, src/components/ElementsPanel.tsx, src/engine/designTextures.ts]
shrink: ShareExportModal calls encodePlanToHash in two separate useMemos. One memo returns {shareUrl, tooLong}. [src/components/ShareExportModal.tsx]
shrink: the 50 mm snap lambda is duplicated between RoomCanvas and Room3DView. One shared snapMm helper. [src/components/RoomCanvas.tsx, src/components/Room3DView.tsx]
delete: unreferenced tests/fixtures/catalog.json and tracked dev logs .api-dev.log/.vite-dev.log. Nothing reads them. [tests/fixtures/catalog.json, .api-dev.log, .vite-dev.log]
delete: vite.config.ts test include of a non-existent *.test.tsx glob and coverage exclude of non-existent api/node-shims.d.ts. Drop both entries. [vite.config.ts]
delete: unused export keywords on internal-only symbols (component *Props, SnapResult, RoomStoreState, WallSpan, CollisionKind, segmentsIntersect, wallById, ENGINE_VERSION, sideClearanceMm, canonicalId, FurnitureShapeProps, named Room3DView export). Keep the default import used by App. [src/components/*.tsx, src/engine/*.ts, src/state/roomStore.ts]
delete: @testing-library/react devDependency — imported nowhere and no React-render tests exist. [package.json]
native: lz-string for URL-hash compression. Replace with platform CompressionStream('deflate-raw') + base64url, keeping a legacy decode fallback for old links. [package.json, src/state/persistence.ts]

net: -610 lines, -2 deps possible.

## Verified already lean

- Zod schemas at the plan/API boundary (src/types/room.ts): real validation, not speculative.
- api/analyze.ts, api/server.ts and api/promptBuilder.ts: request size/schema checks, rate limit, Turnstile, timeout and LLM fallback are trust-boundary code; server uses plain node:http with no framework.
- scripts/validate-catalog.ts: single-purpose; schema validation, duplicate/retailer checks and gzip-size gate all do real work.
- src/engine/geometry.ts, measure.ts, placement.ts, snap.ts, slope.ts (apart from the duplicates above): hand-rolled polygon math/SAT/raycast/projection has no stdlib or platform equivalent; snapping and clamping are the minimum needed.
- src/state/roomStore.ts reducer and subscription-free actions: no external state library or wrapper layer.
- src/state/persistence.ts localStorage/URL handling: straightforward; failure paths are guarded.
- src/components/FengShuiPanel.tsx, BoardsModal.tsx, CatalogSidebar.tsx, RoomContextPanel.tsx, ShareExportModal.tsx, SelectionBar.tsx, CustomFurnitureModal.tsx, FurnitureArt.tsx: direct props/JSX, no single-implementation abstraction.
- src/engine/designTextures.ts: procedural canvas textures are bounded and deterministic; no texture/drawing library.
- src/styles.css: every class selector and custom property is referenced by src or index.html; no dead CSS found.
- index.html, tsconfig.json, eslint.config.js, playwright.config.ts: minimal config.
- Dependencies other than the two flagged above are all imported (React, Konva/react-konva, Three, Zod, lz-string; dev tooling including jsdom and tsx is exercised by scripts/config).
