/** Toast label for an ergonomics score change, or null when it did not move. */
export function scoreDeltaLabel(before: number, after: number): string | null {
  const delta = Math.round(after - before);
  if (delta === 0) return null;
  return delta > 0 ? `Ergonomics +${delta}` : `Ergonomics ${delta}`;
}
