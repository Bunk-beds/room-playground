# Room Playground — UI bug fix + Pedal Playground parity plan

Source of truth for workers. The lead has vision; workers do not — every visual
fact below was observed in Chromium screenshots (`audit/*.png`, 2026-12-24) and
is restated here in prose.

Reference: https://pedalplayground.com (JS app; captured in `audit/pedal-1.png`).
Its shape: top nav bar (logo left; Gallery / Gear / My Boards / What's New right;
Register + Sign in buttons), editable board title under the nav, canvas filling
the viewport, floating vertical icon toolbars pinned left and right, a single
primary "+ Add Gear" button bottom-centre, a scale bar bottom-right, settings
gear, onboarding carousel modal.

We keep the Room Playground domain (rooms, furniture catalog, Feng Shui scoring,
stateless analyze API). Parity means the same *interaction model*, not the pedals.

## A. Bugs observed in our UI (fix all)

- **B1 catalog filter row overflows the sidebar.** At 1440px desktop the 280px
  sidebar clips the "All categories" select and "Max depth" input mid-control.
  Cause: 2-col grid with intrinsic-width inputs and no `min-width: 0`.
- **B2 tablet stacked layout collapses the catalog list.** At 820x1180 the
  catalog shows its filters and exactly one item row, then jumps to the
  disclaimer; the list has no height in the stacked flow.
- **B3 tablet hint bar covers the room.** The absolutely-positioned hint box
  sits over the canvas (covering the door swing) and the zoom buttons overlap
  its right edge.
- **B4 overlapping item labels are unreadable.** Two placed items near the room
  centre draw their name labels on top of each other ("PAX ward…bed frame with
  2 drawers"). Labels need a translucent background pill and must not render
  for unselected items when they would overlap; simplest: pill behind every
  label + hide label of an item unless selected/hovered when another label
  overlaps its box.
- **B5 dark-mode form controls are inconsistent.** In dark theme the catalog
  search input and the width/depth inputs stay white while the retailer/category
  selects render dark-grey with low-contrast text. All form controls must use
  the same `--surface-2` background and `--text` colour in both themes.

## B. Parity features (implement in our domain)

- **P1 top nav bar.** Replace the current toolbar header with: logo+name left,
  editable board title, right-side controls (Boards, Share/Export, theme).
  Move Undo/Redo/Rotate/Delete/Snap/Clearances out of the header (see P2).
- **P2 floating vertical toolbars.** Left rail: Snap 50mm toggle, Clearances
  toggle, + Custom furniture. Right rail: zoom in, zoom out, fit, undo, redo,
  share/export. Icon buttons with aria-labels, 40px tap targets (tablet).
- **P3 bottom-centre "+ Add furniture".** Primary button opens the catalog as a
  bottom sheet / popover panel over the canvas (search + filters + list), not a
  permanent sidebar column. Sidebar column goes away on all viewports.
- **P4 My Boards.** Named saved plans in localStorage (list, create from
  current, rename, delete, switch). Board title in the nav edits the active
  board name. No backend: storage stays local, sharing stays URL-based.
- **P5 scale indicator.** Bottom-right ruler bar showing a round metric/imperial
  length (e.g. "1 m" / "3 ft") that matches the current zoom, like pedal's
  "3 in" bar.

## C. Explicitly out of scope (say so if asked)

### Review notes (ux-reviewer, task-3, 2026-12-24)

- B1 mechanism is `.row > * { flex: 1 }` without `min-width: 0` (flex min-width
  auto), not a 2-col grid. Fixed.
- B2 cause is `.catalog { max-height: 220px }` in the ≤900px query starving the
  flex list. Cap raised to 420px; P3's sheet supersedes it later.
- B3 hint is `pointer-events: none` (visual only); zoom overlap only when the
  "Remove vertex" button widens the cluster past the 170px reserve. Fixed by
  moving the hint above the control row on ≤900px.
- B5 also covers the wall-length edit input (RoomCanvas, inline style, no
  background) — covered by the new global `input, select, textarea` rule.
- Task-2 design decisions (closing reviewer gaps 1-4):
  1. Zoom cluster + P5 scale bar stay INSIDE RoomCanvas (view/fit live there);
     no state lifting. Right rail holds app-level actions only (undo, redo,
     share/export).
  2. P3 e2e impact: planner.spec.ts lines 9, 12, 31, 49 need an "open catalog
     sheet" step; updated in task-2 acceptance.
  3. P5 scale bar computes mm→px from the stage transform inside RoomCanvas.
  4. P3 changes `.app` grid-template-areas (desktop) and the ≤900px query in
     the same commit.
  5. Single author (lead) for all frontend: task-1 and task-2 scopes overlap.

### Out of scope

- Accounts / cloud boards / gallery server (pedal's sign-in). Would need real
  backend auth+DB; spec is stateless by design. Offer to Muse only on request.
- Onboarding carousel tour ("Show Me Around").
- Feng Shui / analyze changes: untouched.

## D. Division of labour

- Lead (vision): all frontend A+B work, screenshots to verify.
- Reviewer (google/gemini-3.8-flash, fork): discuss this plan and the bug list
  with the lead over send_message before implementation; fact-check the lead's
  screenshots descriptions against the code.
- Muse (colab-glimmer, max 2 concurrent): backend only, and only if a backend
  task is approved. None identified in round 1.