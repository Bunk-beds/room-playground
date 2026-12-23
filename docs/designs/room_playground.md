# Room Playground — Top-Down 2D To-Scale Room Planner & Feng Shui Analyzer

*   **Author:** bunkbeds
*   **Status:** Proposed
*   **Date:** 2026-12-23

--------------------------------------------------------------------------------

## Overview

Room Playground is a browser-based, top-down 2D room layout planner inspired by the scale-accurate drag-and-drop workflow of [PedalPlayground](https://pedalplayground.com). Instead of arranging guitar pedals on a pedalboard, users define a room's exact dimensions—including non-rectangular and unconventional floor plans—and arrange real-world furniture footprints from major retailers (IKEA, JYSK, Argos, and Wayfair) alongside custom pieces at true 2D scale.

Users also provide room context (number of occupants, room type, and interior style) and run an AI-assisted Feng Shui and ergonomic convenience scan that grades the layout on a 1–100 score and provides specific move, rotate, or swap recommendations.

## The Problem

People furnishing or rearranging a bedroom or living space face three recurring failures with existing tools:

1.  **Scale mismatches before buying:** Shoppers buy beds, wardrobes, or desks from IKEA, JYSK, Argos, or Wayfair without verifying how pieces fit together alongside door swings, walkways, and existing furniture. Most free planners only offer generic placeholder shapes rather than real product footprints.
2.  **Rigid room templates:** Real bedrooms and flats often do not match simple rectangles. Alcoves, bay windows, chimney breasts, slanted walls, and L-shaped layouts break basic rectangular planners, while full 3D interior design tools require 3D wall/material modeling and higher browser resource usage just to check a 2D floor plan.
3.  **No structured layout feedback:** Even when furniture physically fits inside the walls, users have no quick way to evaluate whether the arrangement works for daily circulation, comfort, and the number of people sharing the room—or whether it conflicts with Form School Feng Shui and spatial ergonomics principles (such as bed placement relative to doors and windows, cramped walkways, or blocked clearance zones).

Room Playground addresses these gaps by pairing a top-down 2D to-scale canvas and curated retailer furniture dimensions with a room-context panel and a 1–100 Feng Shui and convenience analysis.

## Goals

*   **True-to-scale 2D planning:** Render rooms and furniture in accurate real-world units (`cm`, `m`, and `ft/in`) so users can verify physical fit, rotation, and clearances.
*   **Curated retailer furniture catalog:** Provide searchable 2D footprints (width, depth, category, and product metadata) for popular furniture lines from IKEA, JYSK, Argos, and Wayfair (targeting UK/EU metric sizing for V1).
*   **Custom furniture creation:** Allow users to add custom oriented rectangular furniture items with arbitrary width, depth, label, category, and optional front clearance zone (such as drawer pull-out or wardrobe door space).
*   **Standard and unconventional room shapes:** Support rectangular rooms and custom closed-polygon rooms (L-shapes, alcoves, angled walls, bay windows) with placed architectural elements: doors (hinged with swing arc, sliding, or open archway, with a primary entry door flag), windows, wall-mounted radiators (with protrusion depth), and freestanding interior pillars.
*   **Room context inputs:** Provide a dedicated input panel for occupant count, room type (bedroom, studio, home office, living room, dining, or other), design style (e.g., minimalist, Scandinavian, cozy, industrial), and optional user notes so analysis adapts to who uses the space.
*   **Hybrid Feng Shui & convenience score (1–100):** Combine deterministic client-side ergonomics and Form School Feng Shui checks (0–70 points) with a stateless text-LLM qualitative review (0–30 points) to produce a 1–100 score, categorized findings, and specific move, rotate, or swap recommendations.
*   **Zero-login local persistence & stateless sharing:** Auto-save drafts in browser `localStorage`, export/import `.json` and `.png` files, and share layouts via compressed URL hash fragments (`#plan=...`).

## Non-Goals

*   **3D rendering or photorealistic visualization:** The product is a top-down 2D planner. Wall elevation views, 3D walkthroughs, lighting shaders, and material textures are out of scope.
*   **Live e-commerce checkout, pricing, or inventory tracking:** The app will not process purchases, track store stock, or guarantee live pricing from retailer sites.
*   **Architectural or structural CAD certification:** Floor plans are for personal furniture planning only, not for construction permits, electrical/plumbing blueprints, or load-bearing engineering.
*   **Full-home multi-floor modeling:** V1 plans one room at a time rather than linking multi-story house blueprints.
*   **Live or automated bulk scraping of retailer websites:** Neither the browser nor a background cron service will scrape retailer websites in V1 due to anti-bot defenses, UK/EU database rights, ToS restrictions, and maintenance overhead.
*   **User accounts or server-side layout storage:** V1 requires no login and stores no user floor plans in a backend database.

## Critical User Journeys (CUJs)

### CUJ 1: Define an Unconventional Room and Context

*   **Given:** A user opens Room Playground in a desktop or tablet browser with an empty canvas.
*   **When:** The user selects display units (`cm`, `m`, or `ft/in`), draws an L-shaped bedroom by placing wall vertices or editing wall lengths, places an inward-swinging primary entry door and a window on specific walls, and fills out the Room Context box (2 occupants, Bedroom, Scandinavian style).
*   **Then:** The canvas renders the closed polygon to scale with wall length labels, door swing clearance arc, and window markers, and saves the draft locally in `localStorage`.

### CUJ 2: Place Retailer and Custom Furniture to Scale

*   **Given:** A configured room is open on the canvas.
*   **When:** The user searches the curated catalog for an IKEA bed (e.g., MALM) and a JYSK wardrobe, drags both onto the canvas, rotates them into place, and creates a custom desk with exact measured dimensions (140 cm × 65 cm).
*   **Then:** Every item renders at the same real-world scale as the room, snaps to walls or grid increments when snapping is enabled, and highlights overlaps with walls, obstacle furniture, or door swing arcs as the user drags.

### CUJ 3: Run Feng Shui and Convenience Scan

*   **Given:** A room contains walls, a primary entry door, windows, placed furniture, and completed Room Context fields (e.g., 2 occupants, Bedroom).
*   **When:** The user views the live deterministic score (0–70) while arranging items and then clicks "Analyze Layout (AI Review)" for the full 1–100 evaluation.
*   **Then:** The system combines client-computed deterministic findings (bed command position, solid headboard wall support, mirror sightlines, walkway clearances, two-sided bed access for 2 occupants, unobstructed doors/drawers) with the text-LLM qualitative style and zoning review, returning a 1–100 score, categorized findings, and specific move, rotate, or swap recommendations.

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

### High-Level System Architecture

V1 is a **static Single-Page Application (SPA)** backed by a **single stateless serverless/edge function** (`POST /api/analyze`). There is no backend database, no scheduled scraping worker, and no object storage pipeline.

```text
+-----------------------------------------------------------------------+
|                    Browser SPA (React + TypeScript)                   |
|  [Konva 2D Canvas]  [Catalog Search]  [Custom Item]  [Context Panel]  |
|          \                  |                |              /         |
|           +-----------------+----------------+-------------+          |
|                             |                |                        |
|   [Client Geometry & Rules (@flatten-js/core)] [localStorage + #plan] |
|   - Live collision & clearance overlays      - Auto-save drafts       |
|   - Deterministic Feng Shui score (0-70)     - JSON/PNG export        |
+-----------------------------+----------------+------------------------+
                              |                |
        GET /catalog.json     |                | POST /api/analyze
       (Static Bundle / CDN)  |                | (Validated RoomPlan +
                              v                |  Deterministic Findings)
               +-------------------------+     v
               | Static Hosting / CDN    |   +--------------------------+
               | - SPA assets            |   | Stateless Edge Function  |
               | - catalog.uk-eu.json    |   | - Schema & size check    |
               |   (~200-500 SKUs,       |   | - Turnstile + IP limit   |
               |    <100 KB gzipped)     |   | - Daily spend cap guard  |
               +-------------------------+   +------------+-------------+
                                                          |
                                                          v
                                             +--------------------------+
                                             | Text-Only LLM API        |
                                             | (temperature: 0,         |
                                             |  structured JSON output) |
                                             +--------------------------+
```

### Canonical Units & Coordinate System

All internal geometry is stored in **integer millimeters (mm)** on a standard 2D Cartesian plane (`+x` right, `+y` down, origin at the room bounding box top-left). Display units (`cm`, `m`, `ft/in`) are a UI formatting and input-conversion layer so rounding errors do not accumulate when toggling display units.

Every placed furniture item uses its **center point `(xMm, yMm)`** as its anchor and follows a **canonical local orientation** at `rotationDeg = 0`:
*   **`+y` (bottom edge)** is the semantic **front** (wardrobe doors, dresser drawers, desk seating side, mirror reflective face, foot of bed).
*   **`-y` (top edge)** is the semantic **back** (bed headboard, wardrobe back, desk monitor edge).
*   **`frontClearanceMm`** extends outward from the `+y` front edge and rotates with `rotationDeg`.

### Component Breakdown

#### 1. 2D Room & Furniture Canvas Engine

*   **Established 2D libraries:** Uses `Konva` (`react-konva`) for the interactive 2D scene graph (pan/zoom, drag, rotate, snapping guides, PNG export) and `@flatten-js/core` for computational geometry (polygon containment, oriented rectangle intersection, ray-casting for sightlines, and minimum edge-to-edge gap calculations).
*   **Unconventional room geometry:** A room is a closed simple polygon of 3 to 32 vertices (`verticesMm`), with each wall edge identified by a stable `wallId` (so inserting or deleting vertices does not break attached doors or windows). Presets provide Rectangle, L-Shape, Alcove, and Bay Window starting shapes.
*   **Architectural elements:**
    *   **Wall-attached elements** (`door`, `window`, `radiator`) reference `wallId`, `offsetMm`, and `widthMm`. Doors specify `doorType` (`"hinged" | "sliding" | "opening"`), `isPrimaryEntry: boolean`, and for hinged doors `hingeSide` and `swingDirection` (rendering a 90° quarter-circle swing zone). Radiators include `depthMm` (protrusion into the room) so they participate in collision checks.
    *   **Freestanding interior obstacles** (`pillar`) use interior `(xMm, yMm, widthMm, depthMm, rotationDeg)` coordinates rather than wall attachment.
*   **Furniture placement & layers:** V1 furniture footprints are oriented rectangles with a `layer` field (`"floor" | "obstacle"`). Walkable items such as rugs use `layer: "floor"` and do not trigger collisions with beds, desks, or door swings. All other items use `layer: "obstacle"`.

#### 2. Curated Static Furniture Catalog

*   **Curated version-controlled dataset:** Ships a verified JSON file (`catalog.uk-eu.json`) containing 200–500 high-frequency SKUs across IKEA, JYSK, Argos, and Wayfair (beds, wardrobes, desks, sofas, dining tables, chairs, nightstands, dressers, mirrors, rugs) in UK/EU metric dimensions.
*   **Offline refresh workflow:** A maintainer-run CLI script validates and updates `catalog.uk-eu.json` from curated CSV/JSON sources or authorized product feeds and commits verified updates to the repository. Each entry records `lastVerifiedAt` (displayed in the item details drawer).
*   **Client-side search:** The static JSON (<100 KB gzipped) loads with the app and filters synchronously in memory by retailer, category, name, SKU, and max width/depth in under 5 ms.

#### 3. Hybrid Feng Shui & Convenience Scoring Engine (1–100)

Scoring is split into a **live client-side deterministic core (0–70 points)** and an **on-demand stateless text-LLM qualitative review (0–30 points)**.

1.  **Client-Side Deterministic Core (0–70 points):** Runs locally in the browser using `@flatten-js/core` whenever the user finishes dragging or editing, giving live feedback with zero API cost:
    *   **Ergonomics & Circulation (0–35 pts):** Checks hard collisions (furniture outside room polygon, obstacle-to-obstacle overlap, obstacle inside hinged door swing arc), unobstructed front clearance zones (`frontClearanceMm` for wardrobes/dressers/desks), minimum edge-to-edge gap checks around primary walkways (≥ 750 mm ideal, penalized below 600 mm, excluding intentional bedside adjacencies like nightstands next to beds), and occupant-aware rules (when `occupants >= 2` and `roomType === "bedroom"`, penalize a double/queen/king bed whose side edge is within 500 mm of a wall on one side).
    *   **Form School Feng Shui (0–35 pts):** Form School evaluates physical spatial relationships between furniture, walls, doors, and windows (independent of compass direction):
        *   *Command position:* Primary anchor furniture (bed in bedrooms, desk in home offices) should have a clear line of sight to the primary entry door (`isPrimaryEntry: true`) without being directly aligned with the doorway path ("coffin position").
        *   *Solid backing:* Bed headboard (`-y` edge) should sit against a solid wall segment rather than floating in open space or directly covering a window.
        *   *Mirror sightline:* Mirrors (`category === "mirror"`) whose `+y` reflective ray intersects a bed footprint receive a penalty.
        *   *Sharp-corner alignment:* Protruding concave room corners or desk corners aimed directly toward the bed sleeping zone receive a warning penalty.
2.  **Stateless Text-LLM Qualitative Review (0–30 points):** When the user clicks **Analyze Layout (AI Review)**, the client sends the validated `RoomPlan` JSON plus the deterministic breakdown and findings to `POST /api/analyze` (client-side memoization disables redundant clicks until the layout or context changes):
    *   No PNG image is uploaded. The serverless function formats a structured text summary of the room polygon, openings, canonical item positions (`Bed #1`, `Wardrobe #2`), room context (`occupants`, `roomType`, `style`), and deterministic findings. Free-text fields (`notes`, custom `label`) are isolated inside explicit untrusted-data delimiters.
    *   The text-only LLM (`temperature: 0`, strict JSON schema output) scores three anchored 0–10 rubric criteria (0–30 points total): **Visual Balance & Proportion** (0–10), **Functional Zoning for Occupants** (0–10), and **Style Alignment** (0–10), and writes plain-English explanations plus 3–5 specific move, rotate, or swap recommendations referencing item IDs.
    *   **Final score & degradation:** Final score is `clamp(1, 100, deterministicScore + aiContextScore)`. If the LLM API times out, returns invalid JSON, or hits the daily spend cap, `POST /api/analyze` returns `degraded: true` with the deterministic findings and rescaled deterministic score (or 0–70 breakdown clearly labeled as deterministic-only) so the user is never blocked.

#### 4. Local-First Persistence & Stateless URL Sharing

*   **Local drafts:** Auto-saved to `localStorage` with `schemaVersion` migration hooks and `QuotaExceededError` handling (prompting the user to delete old drafts or export `.json`).
*   **File export/import:** Client-side `.json` plan export/import and Konva canvas `.png` export.
*   **Stateless URL sharing:** Clicking **Share** compresses the `RoomPlan` JSON (typically 2–10 KB raw → ~600–2,000 bytes compressed) into a URL hash fragment (`/#plan=<compressed>`). Opening a shared URL validates the decompressed byte size (max 100 KB to block zip bombs) and loads the plan into the viewer's workspace with zero backend storage.

### Core Data Schemas

```ts
type FurnitureCategory =
  | "bed" | "wardrobe" | "desk" | "sofa" | "table"
  | "chair" | "mirror" | "storage" | "nightstand" | "rug" | "other";

type DisplayUnits = "cm" | "m" | "ft_in";

interface CatalogItem {
  id: string;                  // "<retailer>:<sku>"
  retailer: "ikea" | "jysk" | "argos" | "wayfair";
  sku: string;
  name: string;
  category: FurnitureCategory;
  layer: "floor" | "obstacle";
  widthMm: number;             // along local X axis
  depthMm: number;             // along local Y axis
  heightMm: number | null;     // informational metadata shown in UI details only
  defaultFrontClearanceMm: number;
  sourceUrl: string;
  lastVerifiedAt: string;      // ISO-8601 date
}

interface RoomWall {
  wallId: string;
  startMm: { x: number; y: number };
  endMm: { x: number; y: number };
}

interface ArchitecturalElement {
  id: string;
  type: "door" | "window" | "radiator" | "pillar";
  // Wall-attached elements (door, window, radiator)
  wallId?: string;
  offsetMm?: number;
  widthMm: number;
  depthMm?: number;            // protrusion for radiator, depth for pillar
  // Door-specific
  doorType?: "hinged" | "sliding" | "opening";
  isPrimaryEntry?: boolean;
  swingDirection?: "inward" | "outward";
  hingeSide?: "left" | "right";
  // Freestanding interior obstacle (pillar)
  xMm?: number;
  yMm?: number;
  rotationDeg?: number;
}

interface PlacedFurniture {
  instanceId: string;
  catalogId: string | null;    // null for custom furniture
  label: string;               // max 60 chars
  category: FurnitureCategory;
  layer: "floor" | "obstacle";
  xMm: number;                 // center X
  yMm: number;                 // center Y
  widthMm: number;
  depthMm: number;
  rotationDeg: number;         // 0-359; local +Y is semantic front, -Y is back
  frontClearanceMm: number;
}

interface RoomContext {
  occupants: number;           // 1..10
  roomType: "bedroom" | "living_room" | "home_office" | "studio" | "dining" | "other";
  style: string;               // e.g., "scandinavian", "minimalist", "cozy"
  notes: string;               // max 500 chars
}

interface RoomPlan {
  schemaVersion: 1;
  unitsDisplay: DisplayUnits;
  walls: RoomWall[];           // ordered closed simple polygon (3..32 edges)
  architecturalElements: ArchitecturalElement[];
  furniture: PlacedFurniture[];
  context: RoomContext;
}

interface FengShuiReport {
  engineVersion: string;
  degraded: boolean;           // true when LLM unavailable and deterministic-only returned
  totalScore: number;          // 1..100
  breakdown: {
    ergonomics: number;        // 0..35 (deterministic)
    formSchool: number;        // 0..35 (deterministic)
    visualBalanceAi: number;   // 0..10 (LLM)
    zoningAi: number;          // 0..10 (LLM)
    styleAlignmentAi: number;  // 0..10 (LLM)
  };
  findings: Array<{
    ruleId: string;
    source: "deterministic" | "ai";
    severity: "critical" | "warning" | "positive";
    title: string;
    explanation: string;
    affectedItemIds: string[];
  }>;
  recommendations: Array<{
    priority: number;
    action: string;
    targetItemIds: string[];
  }>;
}
```

--------------------------------------------------------------------------------

## Alternatives Considered

### Alternative A: Automated Multi-Retailer Scraping Pipeline + CDN Shard Storage

*   **Pros:** Could theoretically index tens of thousands of SKUs across IKEA, JYSK, Argos, and Wayfair without manual curation.
*   **Cons:** High operational maintenance across four sites with active anti-bot defenses (Akamai/Cloudflare), UK/EU Sui Generis Database Rights and ToS legal exposure, multi-megabyte client catalog payloads, and silent stale-SKU drift when parsers fail.
*   **Reason for Rejection:** Rejected by author: V1 does not justify a scheduled scraping worker and CDN shard pipeline when a curated 200–500 SKU static JSON catalog plus custom furniture entry covers core user needs with zero backend infrastructure.

### Alternative B: Account-Backed Cloud Storage or Server-Side Postgres Share Snapshots

*   **Pros:** Short `/s/<id>` URLs and cross-device sync (with accounts).
*   **Cons:** Introduces Postgres, a persistent backend service, unauthenticated storage abuse vectors, read-time write amplification, and 180-day cleanup jobs—none of which are required by V1 Goals or CUJs.
*   **Reason for Rejection:** Rejected by author: Compressed URL hash fragments (`#plan=...`), `localStorage`, and `.json` export/import deliver local drafts and sharing with zero database overhead.

### Alternative C: Multimodal Vision LLM with Client-Rendered PNG Upload

*   **Pros:** Gives the LLM a visual image of the room layout alongside JSON coordinates.
*   **Cons:** Accepting unauthenticated client PNGs creates a visual prompt-injection and open vision-proxy abuse vector; server-side SVG-to-PNG rasterization adds native rendering dependencies, CPU overhead, and higher vision-token latency/cost before proving text-only structured geometry is insufficient.
*   **Reason for Rejection:** Rejected by author: Passing validated structured geometry and deterministic spatial findings to a text-only LLM eliminates the image trust boundary and keeps `POST /api/analyze` lightweight and stateless.

### Alternative D: Custom From-Scratch 2D Canvas & Geometry Engine

*   **Pros:** Zero third-party canvas/geometry dependencies.
*   **Cons:** High bug risk in polygon containment, rotated collision math, hit-testing, and pan/zoom handling (earlier draft mistakenly specified SAT for concave shapes).
*   **Reason for Rejection:** Rejected by author: Using `react-konva` and `@flatten-js/core` eliminates reinventing 2D scene graphs and computational geometry primitives.

### Alternative E: Pure Deterministic Rules Engine (No AI Layer)

*   **Pros:** Zero LLM API cost, zero backend endpoint needed, 100% deterministic.
*   **Cons:** Cannot interpret free-text interior style preferences, room notes, or qualitative zoning trade-offs requested in the Room Context box.
*   **Reason for Rejection:** Rejected by author: A hybrid split (0–70 live client deterministic core + 0–30 on-demand text LLM) preserves reproducible spatial accuracy while still delivering tailored qualitative advice.

--------------------------------------------------------------------------------

## Risks, Limits & Mitigations

### System Limits (Hard Caps)

*   **Room geometry:** 3 to 32 polygon vertices; wall lengths between 300 mm and 25,000 mm.
*   **Furniture items:** Maximum 40 placed items per room plan.
*   **Catalog size (V1):** 200–500 curated SKUs (<100 KB gzipped) in a single UK/EU metric static bundle.
*   **API & URL payloads:** Maximum 100 KB JSON body on `POST /api/analyze`; maximum 100 KB decompressed size when decoding `#plan=...` URL fragments; maximum 500 characters for `context.notes` and 60 characters per item `label`.

### Failure Modes & Mitigations

*   **LLM outage, timeout, or invalid JSON:** `POST /api/analyze` enforces a 12-second upstream timeout and strict JSON schema validation on the LLM response. On failure, it returns HTTP 200 with `degraded: true` and the deterministic 0–70 findings so users still receive spatial feedback.
*   **Anonymous LLM endpoint abuse & cost spikes:** Protect `POST /api/analyze` with an invisible bot challenge (Cloudflare Turnstile), per-IP rate limiting (e.g., 10 scans/hour), and a global daily spend/request circuit breaker that switches to `degraded: true` when exhausted.
*   **Prompt injection via custom labels or room notes:** Sanitize and pass `context.notes` and custom `label` strings inside delimited untrusted-data blocks in the LLM prompt; refer to furniture by canonical IDs (`bed_1`, `wardrobe_2`) in the structured geometry summary.
*   **Stale retailer dimensions:** Display `lastVerifiedAt` and a verification disclaimer ("Verify exact retailer dimensions before purchase") on catalog items, and allow users to edit dimensions on any placed piece.
*   **URL truncation in messaging apps:** If a compressed `#plan=...` URL exceeds 4,000 characters, warn the user in the Share modal and offer one-click `.json` file export as the fallback.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Performance & Latency:**
    *   Canvas drag/rotate and collision overlays must complete in under 16 ms (p95) for rooms with up to 40 items.
    *   Catalog filtering over up to 500 items must complete in under 10 ms (p95) synchronously in memory.
    *   Client-side deterministic Feng Shui evaluation must complete in under 50 ms (p95) on drag-end.
    *   `POST /api/analyze` (external text-LLM dependency) targets under 5 seconds (p95) with a hard 12-second timeout before falling back to `degraded: true`.
*   **Security & Privacy:** No user accounts or server-side storage of personal floor plans. All inputs to `POST /api/analyze` are schema-validated before reaching the LLM provider.
*   **Browser Support:** Modern desktop and tablet browsers (Chrome, Safari, Firefox, Edge) with pointer/touch drag support.

--------------------------------------------------------------------------------

## Future Improvements

*   **Concave & curved furniture footprints:** Add `l_shape` (decomposed into 2 rectangles for collision) and `ellipse` footprints once rectangular V1 usage is validated.
*   **Compass / Bagua Feng Shui layer:** Add optional `northAngleDeg` orientation and Bagua sector overlays for users who want Compass School analysis in addition to Form School.
*   **Multi-region catalogs via authorized affiliate feeds:** Expand beyond UK/EU metric sizing to US imperial SKUs using official affiliate/partner product feeds (Awin, Impact, CJ) rather than scraping.
*   **Optional server-side short links:** Add content-addressed short URLs only if analytics show users frequently hitting `#plan=...` URL length limits.

--------------------------------------------------------------------------------

## Open Questions

*   **Question 1 (Default LLM Model Selection):** `POST /api/analyze` uses an OpenAI-compatible JSON-schema endpoint configured via environment variables (`LLM_API_URL`, `LLM_MODEL`), allowing provider swaps without code changes. Confirm which initial hosted model (e.g., Gemini 2.5 Flash, GPT-4o-mini, or Claude Haiku) and daily spend ceiling to set in production `.env`.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

All implementation files live at the root of the `room-playground` repository.

### Target Files to Create/Modify

#### 1. `package.json` (Create)

*   **Type / Scope:** Project & Dependency Configuration
*   **Proposed Changes:** Define dependencies (`react`, `react-dom`, `konva`, `react-konva`, `@flatten-js/core`, `lz-string`, `zod`) and devDependencies (`vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `@testing-library/react`, `@playwright/test`, `eslint`, `tsx`). Add npm scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `test:e2e`, and `catalog:validate`.

#### 2. `tsconfig.json` & `vite.config.ts` (Create)

*   **Type / Scope:** TypeScript & Build Configuration
*   **Proposed Changes:** Enable strict TypeScript checking (`strict: true`, `noUncheckedIndexedAccess: true`), configure `@/` path alias to `src/`, and configure Vite dev server proxy forwarding `/api/*` to the local serverless runner.

#### 3. `.env.example` & `README.md` (Create / Modify)

*   **Type / Scope:** Environment Configuration & Documentation
*   **Proposed Changes:** Document required runtime environment variables (`LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`, `DAILY_ANALYZE_BUDGET_CAP`, `IP_RATE_LIMIT_PER_HOUR`) and local development, catalog validation, and deployment steps.

#### 4. `src/types/room.ts` (Create)

*   **Type / Scope:** TypeScript Domain Types & Zod Validation Schemas
*   **Proposed Changes:** Define all canonical interfaces (`FurnitureCategory`, `DisplayUnits`, `CatalogItem`, `RoomWall`, `ArchitecturalElement`, `PlacedFurniture`, `RoomContext`, `RoomPlan`, `FengShuiReport`) and matching Zod validators (`CatalogItemSchema`, `RoomPlanSchema`, `AnalyzeRequestSchema`, `FengShuiReportSchema`) enforcing hard caps (3–32 walls, 300–25,000 mm lengths, max 40 furniture items, max 60-char labels, max 500-char notes).

#### 5. `public/catalog.uk-eu.json` (Create)

*   **Type / Scope:** Curated Static Furniture Dataset
*   **Proposed Changes:** Populate 200–500 verified UK/EU metric furniture footprints across IKEA, JYSK, Argos, and Wayfair (beds, wardrobes, desks, sofas, tables, chairs, nightstands, dressers, mirrors, rugs) with canonical `widthMm`, `depthMm`, `heightMm`, `layer`, `defaultFrontClearanceMm`, `sourceUrl`, and `lastVerifiedAt`. Keep total gzipped payload under 100 KB.

#### 6. `scripts/validate-catalog.ts` (Create)

*   **Type / Scope:** Catalog Validation CLI Script
*   **Proposed Changes:** Read `public/catalog.uk-eu.json`, validate every entry against `CatalogItemSchema`, verify unique `<retailer>:<sku>` IDs, check dimension bounds (`100..5000 mm`), measure gzipped byte size against the 100 KB ceiling, and exit non-zero on any failure.

#### 7. `src/engine/units.ts` (Create)

*   **Type / Scope:** Unit Conversion & Formatting Utility
*   **Proposed Changes:** Export `mmToDisplay(mm, units)`, `displayToMm(input, units)`, and `formatDimension(mm, units)` supporting `cm`, `m`, and `ft/in` while keeping all internal mutations in integer millimeters.

#### 8. `src/engine/geometry.ts` (Create)

*   **Type / Scope:** 2D Computational Geometry Module (`@flatten-js/core`)
*   **Proposed Changes:** Implement `validateRoomPolygon(walls)` (closed, simple, non-self-intersecting), `getFurniturePolygon(item)` (oriented rectangle from center `(xMm, yMm)` and `rotationDeg`), `getClearancePolygon(item)` (extending `frontClearanceMm` along local `+y`), `getDoorSwingPolygon(door, walls)` (90° quarter-circle polygon approximation), `getRadiatorPolygon(radiator, walls)` (protruding by `depthMm`), `detectCollisions(plan)` (polygon containment + obstacle overlaps skipping `layer === "floor"` + door-swing intersections), and `castSemanticRay(item, direction, maxDistMm)` for mirror and sightline checks.

#### 9. `src/engine/fengShuiRules.ts` (Create)

*   **Type / Scope:** Deterministic Spatial & Form School Feng Shui Engine (0–70 pts)
*   **Proposed Changes:** Export `evaluateRoomDeterministic(plan: RoomPlan)` returning `{ ergonomics, formSchool, findings }`. Implement:
    *   **Ergonomics (0–35 pts):** Hard collision penalties, blocked hinged door swing, blocked `frontClearanceMm` zones, edge-to-edge walkway gap checks (≥ 750 mm ideal, penalized < 600 mm, exempting nightstands adjacent to beds), and 2+ occupant bed access check (penalize double/king beds with < 500 mm clearance on one side).
    *   **Form School Feng Shui (0–35 pts):** Primary entry door (`isPrimaryEntry: true`) command-position sightline and coffin-position alignment check for beds/desks, solid wall backing behind bed `-y` headboard edge (penalizing window/floating placement), mirror `+y` ray intersection with beds, and concave wall corner alignment toward bed sleeping zones.

#### 10. `src/engine/roomPresets.ts` (Create)

*   **Type / Scope:** Unconventional Room Shape Preset Generators
*   **Proposed Changes:** Export preset builders (`createRectangleRoom`, `createLShapeRoom`, `createAlcoveRoom`, `createBayWindowRoom`) returning valid `RoomPlan` objects with stable `wallId`s, a default primary entry door, and a window.

#### 11. `src/state/persistence.ts` (Create)

*   **Type / Scope:** Local Persistence, File Export/Import & Stateless URL Sharing
*   **Proposed Changes:** Export `saveDraftToLocalStorage(plan)` (handling `QuotaExceededError` gracefully), `loadDraftFromLocalStorage()` (with `schemaVersion` migration hook), `encodePlanToHash(plan)` (using `lz-string` URI-safe compression + length warning flag if > 4,000 chars), `decodePlanFromHash(hash)` (enforcing 100 KB decompressed byte cap before `JSON.parse` + `RoomPlanSchema` validation), and JSON file download/upload helpers.

#### 12. `src/state/roomStore.ts` (Create)

*   **Type / Scope:** Client Application State Store
*   **Proposed Changes:** Manage active `RoomPlan`, undo/redo stack (up to 50 steps), selected entity ID, snapping toggle (grid/wall), live `collisions`, live deterministic `FengShuiReport` preview, AI scan loading/error state, and `lastAnalyzedPlanHash` memoization to prevent duplicate `POST /api/analyze` requests until the plan mutates.

#### 13. `src/components/RoomCanvas.tsx` (Create)

*   **Type / Scope:** Interactive 2D Canvas Component (`react-konva`)
*   **Proposed Changes:** Render room polygon, wall length labels (click to edit exact wall length), draggable vertices (with add/delete vertex controls), architectural elements (hinged door arcs, sliding doors, windows, protruding radiators, freestanding pillars), and draggable/rotatable furniture rectangles with semantic front-edge markers, optional clearance overlays, live red collision highlights, and PNG stage export callback.

#### 14. `src/components/CatalogSidebar.tsx` (Create)

*   **Type / Scope:** Furniture Catalog Search & Browser Component
*   **Proposed Changes:** Fetch `/catalog.uk-eu.json` once on mount, filter synchronously by retailer (`ikea`, `jysk`, `argos`, `wayfair`), category, search text, and max width/depth, display dimensions in active `DisplayUnits`, show `lastVerifiedAt` plus dimension-verification disclaimer, and dispatch add-to-canvas actions.

#### 15. `src/components/CustomFurnitureModal.tsx` (Create)

*   **Type / Scope:** Custom Furniture Creation Form
*   **Proposed Changes:** Modal form to create custom oriented rectangular furniture (`catalogId: null`) with validated label, category, layer (`obstacle` vs. `floor`), width, depth (converted from active display units to integer mm), and optional `frontClearanceMm`.

#### 16. `src/components/RoomContextPanel.tsx` (Create)

*   **Type / Scope:** Room Context & Settings Panel
*   **Proposed Changes:** Render inputs for `occupants` (1–10), `roomType`, `style`, and `notes` (500-char limit with counter), plus display unit switcher (`cm`, `m`, `ft/in`) and room shape preset selector.

#### 17. `src/components/FengShuiPanel.tsx` (Create)

*   **Type / Scope:** Live Score & AI Analysis Panel
*   **Proposed Changes:** Display live deterministic score (0–70) and findings, integrate Cloudflare Turnstile verification token on demand, trigger `POST /api/analyze` for the full 1–100 score, render a clear `degraded` notice if LLM review is unavailable, and list prioritized recommendations that highlight `affectedItemIds` on the canvas when hovered.

#### 18. `src/components/ShareExportModal.tsx` (Create)

*   **Type / Scope:** Sharing & Export Modal
*   **Proposed Changes:** Generate and copy `#plan=<compressed>` links, display a truncation warning + `.json` export button when URL length exceeds 4,000 characters, and provide `.json` import and `.png` floor plan download triggers.

#### 19. `src/App.tsx` & `src/main.tsx` (Create)

*   **Type / Scope:** Application Shell & Entry Point
*   **Proposed Changes:** Assemble responsive desktop/tablet layout (top toolbar, left catalog/room panel, center `RoomCanvas`, right `RoomContextPanel` and `FengShuiPanel`), hydrate initial state from `#plan=` URL hash or `localStorage`, and bind keyboard shortcuts (undo/redo, rotate, delete).

#### 20. `api/promptBuilder.ts` (Create)

*   **Type / Scope:** LLM Prompt Construction & Injection Isolation Module
*   **Proposed Changes:** Export `buildAnalyzePrompt(plan, deterministicResult)` generating a compact spatial summary using canonical IDs (`bed_1`, `wardrobe_2`), deterministic findings, and the 3 × 0–10 anchored rubric criteria (`visualBalanceAi`, `zoningAi`, `styleAlignmentAi`), while isolating user `notes` and custom `label` text inside delimited untrusted-data blocks.

#### 21. `api/analyze.ts` (Create)

*   **Type / Scope:** Stateless Serverless/Edge Function (`POST /api/analyze`)
*   **Proposed Changes:** Enforce ≤ 100 KB request body limit, validate payload with `AnalyzeRequestSchema`, verify Cloudflare Turnstile token, apply per-IP rate limit and daily budget circuit breaker, call configured text-only LLM API (`temperature: 0`, strict JSON schema, 12-second timeout), clamp total score to `1..100`, and return HTTP 200 with `degraded: true` and deterministic findings on any upstream timeout, parse failure, or cap exhaustion.

#### 22. `tests/unit/geometry.test.ts` (Create)

*   **Type / Scope:** Unit Tests (Geometry & Collisions)
*   **Proposed Changes:** Verify valid/invalid polygon detection (self-intersection, <3 or >32 vertices), rotated furniture containment and overlap, `layer: "floor"` rug exemption, hinged door swing arc collisions, radiator protrusion collisions, freestanding pillar collisions, and mirror `+y` sightline intersections.

#### 23. `tests/unit/fengShuiRules.test.ts` (Create)

*   **Type / Scope:** Unit Tests (Deterministic Feng Shui & Ergonomics)
*   **Proposed Changes:** Verify command-position scoring, coffin-position penalty, headboard-against-window vs. solid-wall scoring, mirror-facing-bed penalty, 2-occupant one-sided bed access penalty, and bedside nightstand walkway exemption.

#### 24. `tests/unit/persistence.test.ts` (Create)

*   **Type / Scope:** Unit Tests (Persistence & URL Sharing)
*   **Proposed Changes:** Verify `#plan=` compression round-trip fidelity, rejection of decompressed payloads > 100 KB, >4,000-char warning trigger, `localStorage` `QuotaExceededError` fallback, and malformed JSON import rejection.

#### 25. `tests/unit/analyzeApi.test.ts` (Create)

*   **Type / Scope:** Unit / Integration Tests (Serverless API)
*   **Proposed Changes:** Verify oversized payload rejection, Zod schema rejection, prompt-injection delimiter isolation in `buildAnalyzePrompt`, mocked LLM JSON scoring (`1..100` clamping), 12-second timeout / invalid JSON degradation (`degraded: true`), and daily budget circuit breaker behavior.

#### 26. `tests/e2e/planner.spec.ts` (Create)

*   **Type / Scope:** End-to-End Browser Tests (Playwright)
*   **Proposed Changes:** Automate CUJ 1 (L-shaped room, primary door, window, 2-occupant context), CUJ 2 (search IKEA/JYSK catalog, place items, add custom desk, verify collision highlight), CUJ 3 (verify live deterministic 0–70 score and mocked `POST /api/analyze` 1–100 report), and `#plan=` share URL reload.

### Verification Plan

*   **Compilation/Build:** `npm run typecheck && npm run build` (zero TypeScript errors, clean Vite production bundle).
*   **Catalog Validation:** `npm run catalog:validate` (all SKUs pass `CatalogItemSchema` and gzipped catalog < 100 KB).
*   **Unit & API Tests:** `npm test` (Vitest) passing all geometry, Feng Shui rules, persistence, and serverless API tests.
*   **Static Analysis & Linting:** `npm run lint` (ESLint with zero errors).
*   **Test Coverage Requirement:** ≥ 85% branch coverage on `src/engine/` and `api/`.
*   **E2E/Integration:** `npm run test:e2e` (Playwright) passing CUJ 1–3 and URL sharing in Chromium on desktop and tablet viewports.

--------------------------------------------------------------------------------

*Drafted with EGM (Elephant-Goldfish Method)*
