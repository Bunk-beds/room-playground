import type { DisplayUnits } from "@/types/room";

export function displayToMm(value: number, units: DisplayUnits): number {
  const mm = units === "cm" ? value * 10 : units === "m" ? value * 1000 : value * 25.4;
  return Math.round(mm);
}

/** Floor area in mm² as display text, one decimal (e.g. "12.0 m²"). */
export function formatArea(units: DisplayUnits, areaMm2: number): string {
  return units === "ft_in"
    ? `${(areaMm2 / 92903.04).toFixed(1)} ft²`
    : `${(areaMm2 / 1e6).toFixed(1)} m²`;
}

export function formatDimension(mm: number, units: DisplayUnits): string {
  if (units === "cm") return `${Math.round(mm / 10)} cm`;
  if (units === "m") return `${(mm / 1000).toFixed(2)} m`;
  const totalIn = Math.round(mm / 25.4);
  const ft = Math.floor(totalIn / 12);
  const inch = totalIn % 12;
  return inch > 0 ? `${ft}′ ${inch}″` : `${ft}′`;
}