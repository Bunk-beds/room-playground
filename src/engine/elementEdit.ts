// Pure helpers for Sims-style canvas manipulation (task-6): dragging
// wall-attached elements along their wall, edge-resizing them, and snapping
// furniture rotation. All values in millimetres unless noted.

/** ArchitecturalElementSchema width floor. */
export const MIN_ELEMENT_WIDTH_MM = 100;
/** DimensionMmSchema bounds, matching the SelectionBar clamp. */
export const MIN_FURNITURE_DIM_MM = 100;
export const MAX_FURNITURE_DIM_MM = 5000;

/** Clamp offsetMm so [offset, offset + width] fits inside the wall. */
export function clampWallOffset(offsetMm: number, widthMm: number, wallLenMm: number): number {
  return Math.min(Math.max(offsetMm, 0), Math.max(0, wallLenMm - widthMm));
}

/**
 * Resize a wall-attached element by dragging one end to `edgeMm` (distance
 * along the wall from the wall start); the opposite end stays put. Result is
 * clamped to the wall and to MIN_ELEMENT_WIDTH_MM.
 */
export function resizeAlongWall(
  offsetMm: number,
  widthMm: number,
  wallLenMm: number,
  edge: "start" | "end",
  edgeMm: number,
): { offsetMm: number; widthMm: number } {
  if (edge === "start") {
    const fixedEnd = offsetMm + widthMm;
    const start = Math.min(Math.max(edgeMm, 0), fixedEnd - MIN_ELEMENT_WIDTH_MM);
    return { offsetMm: start, widthMm: fixedEnd - start };
  }
  const fixedStart = offsetMm;
  const end = Math.min(Math.max(edgeMm, fixedStart + MIN_ELEMENT_WIDTH_MM), wallLenMm);
  return { offsetMm: fixedStart, widthMm: end - fixedStart };
}

/** Snap deg to the nearest multiple of stepDeg when within thresholdDeg. */
export function snapAngleDeg(deg: number, stepDeg = 15, thresholdDeg = 4): number {
  const snapped = Math.round(deg / stepDeg) * stepDeg;
  if (Math.abs(deg - snapped) > thresholdDeg) return deg;
  return snapped === 0 ? 0 : snapped; // normalize -0 to +0
}

/** Normalize any angle to [0, 360). */
export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Clamp a furniture width/depth to the schema bounds. */
export function clampFurnitureDim(mm: number): number {
  return Math.min(MAX_FURNITURE_DIM_MM, Math.max(MIN_FURNITURE_DIM_MM, Math.round(mm)));
}