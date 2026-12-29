import type { PlacedFurniture } from "@/types/room";

/** Shared PlacedFurniture factory for unit tests; per-file defaults go in a
 *  one-line wrapper that spreads its own fields under `over`. */
export function makeItem(over: Partial<PlacedFurniture> = {}): PlacedFurniture {
  return {
    instanceId: "f1",
    catalogId: null,
    label: "Test item",
    category: "desk",
    layer: "obstacle",
    xMm: 2000,
    yMm: 1500,
    widthMm: 1200,
    depthMm: 600,
    rotationDeg: 0,
    frontClearanceMm: 0,
    ...over,
  };
}