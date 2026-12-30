# Room Playground

Top-down 2D, to-scale room planner. Place furniture from a catalog, edit walls
to exact dimensions, and score a layout for Feng Shui and ergonomics.

- **Frontend:** Vite + React + Konva (react-konva) SPA. Planning works without
  a backend.
- **Backend:** one stateless endpoint, `POST /api/analyze` (plain `node:http`
  via `api/server.ts`), which merges deterministic rule scores with an
  optional LLM review. Without LLM configuration it returns deterministic-only
  scores (`degraded: true`).

## Quick start

```sh
npm install
npm run api:dev   # optional backend on :3001
npm run dev       # frontend on :5173; Vite proxies /api/* to :3001
```

Copy `.env.example` to `.env` and set values as needed (see below).

## Layout

- **Top nav:** editable board title, **My Boards** (named boards stored in
  `localStorage`), and a light/dark theme toggle.
- **Floating left rail** (`Placement tools`): snap toggle, clearances toggle,
  grid toggle, custom item.
- **Floating right rail** (`Board tools`): undo, redo, rotate, delete, and
  **Share / Export**.
- **Bottom-centre "+ Add furniture"** button opens the catalog as a sheet
  dialog (search, category/retailer/max-width filters, custom furniture).
- **Zoom-aware scale bar** on the canvas, sized from the current view scale.

## Wall editing

On the canvas:

- Click a wall's length label to type an exact length for that wall.
- Drag a vertex circle to move a corner.
- Double-click a wall to split it at that point, inserting a vertex.
- Select a vertex and choose **Remove vertex** to merge the two adjacent
  walls.

## Keyboard and canvas feedback

Shortcuts (ignored while typing in form fields):

- **Arrow keys** nudge the selection — 50 mm with snap on, 10 mm with it off.
- **R** rotates the selected item; **Ctrl/Cmd+D** duplicates it;
  **Delete/Backspace** removes it; **Escape** deselects or closes an open dialog.

Left rail toggles: **Snap**, **Clearances**, **Grid** (500 mm guide lines),
and **Custom item**.

Canvas feedback:

- A skirting-board strip renders inside each wall.
- Selecting an item shows gap measures: dashed lines with boxed distances to
  the nearest wall and nearest obstacle.
- Hovered items get a slight scale-up and drop shadow.
- Placed items scale in; after a drag an item glides to its snapped position.

Toasts confirm add/remove/duplicate. The top nav shows room stats (floor
area, item count, floor coverage %), and an empty room shows a hint to add
furniture.

## Sharing and persistence

- **URL hash:** share a plan as `#plan=<lz-string-compressed plan>`; opening
  the link starts a new board from it. Links over ~4000 characters show a
  truncation warning, with JSON export as the fallback.
- **Boards:** the active board is auto-saved to `localStorage`; **My Boards**
  lists, creates, switches, and deletes named boards.
- **JSON export/import:** save and reload a plan as a `.json` file.
- **PNG export:** download a rendered image of the plan.

## Scoring: `POST /api/analyze`

Stateless: no cookies, no storage, no images. Request body (max 100 KB) is
`{ plan, deterministic }`, where `deterministic` carries the client-computed
ergonomics and Form School scores (0–70 total) plus findings. The server adds
an optional LLM review (visual balance, zoning, style alignment; 0–30) and
returns a `FengShuiReport`. Always HTTP 200 on valid input, 400 on bad
body/schema. See `docs/contracts/api.md` for the full contract.

Configuration (`.env.example`). `npm run api:dev` loads `.env` automatically
(`tsx --env-file-if-exists=.env`), so the values below take effect as-is:

| Variable | Purpose |
|---|---|
| `LLM_API_URL` | OpenAI-compatible chat completions endpoint. Unset = degraded mode. |
| `LLM_API_KEY` | API key for `LLM_API_URL`. |
| `LLM_MODEL` | Model name for `LLM_API_URL`. |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile secret. Unset = verification skipped (local dev). |
| `DAILY_ANALYZE_BUDGET_CAP` | Max analyze requests per day (default `200`); exhaustion returns degraded. |
| `IP_RATE_LIMIT_PER_HOUR` | Max analyze requests per IP per hour (default `10`). |
| `PORT` | Backend dev-server port (default `3001`). |

## Furniture catalog

`public/catalog.uk-eu.json` holds curated item dimensions. Validate it
against the schema before committing changes:

```sh
npm run catalog:validate   # runs scripts/validate-catalog.ts
```

## Scripts

| Script | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server. |
| `npm run build` | Production build to `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npm run typecheck` | Type-check with `tsc --noEmit`. |
| `npm run lint` | Lint with ESLint. |
| `npm test` | Run unit tests with Vitest. |
| `npm run test:coverage` | Run unit tests with coverage. |
| `npm run test:e2e` | Run Playwright end-to-end tests. |
| `npm run catalog:validate` | Validate the furniture catalog against its schema. |
| `npm run api:dev` | Start the analyze API dev server on `:3001`. |

## Project layout

```
src/engine/        geometry, wall editing, Feng Shui rules, presets, units
src/state/         store, board/hash/localStorage persistence
src/components/    canvas, catalog sheet, panels, modals
src/types/room.ts  shared plan, catalog, and analyze request/report schemas
api/               analyze endpoint, prompt builder, dev server
scripts/           catalog validation
docs/contracts/    API contract
tests/             unit + e2e tests
```
