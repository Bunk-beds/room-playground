import type { DisplayUnits } from "@/types/room";

export function mmToDisplay(mm: number, units: DisplayUnits): number {
  if (units === "cm") return mm / 10;
  if (units === "m") return mm / 1000;
  return mm / 25.4;
}

export function displayToMm(value: number, units: DisplayUnits): number {
  const mm = units === "cm" ? value * 10 : units === "m" ? value * 1000 : value * 25.4;
  return Math.round(mm);
}

export function formatDimension(mm: number, units: DisplayUnits): string {
  if (units === "cm") return `${Math.round(mm / 10)} cm`;
  if (units === "m") return `${(mm / 1000).toFixed(2)} m`;
  const totalIn = Math.round(mm / 25.4);
  const ft = Math.floor(totalIn / 12);
  const inch = totalIn % 12;
  return inch > 0 ? `${ft}′ ${inch}″` : `${ft}′`;
}