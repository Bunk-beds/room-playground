# Room Playground

Top-down 2D to-scale room layout planner with curated furniture dimensions and AI-assisted Feng Shui & ergonomics scoring.

- **Frontend:** Vite + React + Konva (react-konva) SPA. No backend required for planning.
- **Backend:** single stateless `POST /api/analyze` (Node/Express) that merges deterministic rule scores with an optional LLM review. Without an LLM key it degrades gracefully to deterministic-only scoring.

## Quick start

```sh
npm install
npm run api:dev      # backend on :3001 (optional; frontend works without it)
npm run dev          # frontend on :5173
```

The frontend calls `/api/analyze` same-origin. For local dev, either run both servers and proxy, or set `VITE_API_BASE` — see `vite.config.ts`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Unit tests (vitest, jsdom) |
| `npm run test:e2e` | Playwright e2e (builds first) |
| `npm run catalog:validate` | Validates `public/catalog.uk-eu.json` against the schema |
| `npm run api:dev` | Runs the analyze API locally |

## Layout

```
src/engine/        geometry, Feng Shui rules, room presets, units (pure, tested)
src/state/         store, URL-hash + localStorage persistence
src/components/    canvas, catalog sidebar, panels, modals
api/               analyze endpoint, prompt builder, dev server
scripts/           catalog seed generator + validator
docs/contracts/    the shared API contract both sides build against
tests/             unit + e2e
```

## Furniture catalog

`public/catalog.uk-eu.json` (205 entries, ~10 KB gzipped) holds curated dimensions for common IKEA/JYSK/Argos/Wayfair items. It is seed data for planning only — verify exact retailer dimensions before purchasing. Regenerate with `node scripts/gen-catalog-seed.mjs`, validate with `npm run catalog:validate`.

## Sharing

Plans are shareable via URL hash (`#plan=...`, lz-string compressed) and JSON/PNG export. Links above ~4000 characters show a truncation warning.

## Scoring

Deterministic findings (ergonomics & circulation, Form School) score 0–70 and work offline. The optional AI review adds visual balance, functional zoning, and style alignment (0–30) via any OpenAI-compatible endpoint (`LLM_API_URL`, `LLM_API_KEY`, `LLM_MODEL` in `.env`). Scores are guidance, not professional advice.