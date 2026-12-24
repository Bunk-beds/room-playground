import LZString from "lz-string";
import {
  MAX_DECOMPRESSED_HASH_BYTES,
  RoomPlanSchema,
  URL_HASH_WARN_CHARS,
  type RoomPlan,
} from "@/types/room";

const STORAGE_KEY = "room-playground:draft";

export function encodePlanToHash(plan: RoomPlan): { hash: string; tooLong: boolean } {
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(plan));
  const hash = `#plan=${compressed}`;
  return { hash, tooLong: hash.length > URL_HASH_WARN_CHARS };
}

export function decodePlanFromHash(hash: string): { plan?: RoomPlan; error?: string } {
  const match = hash.match(/plan=([^&]+)/);
  if (!match) return { error: "No plan found in URL hash" };
  let json: string | null;
  try {
    json = LZString.decompressFromEncodedURIComponent(match[1]!);
  } catch {
    return { error: "Could not decompress plan" };
  }
  if (!json) return { error: "Could not decompress plan" };
  if (new TextEncoder().encode(json).length > MAX_DECOMPRESSED_HASH_BYTES) {
    return { error: "Plan is too large to load from the URL" };
  }
  return parsePlanJson(json);
}

export function parsePlanJson(json: string): { plan?: RoomPlan; error?: string } {
  let unknown: unknown;
  try {
    unknown = JSON.parse(json);
  } catch {
    return { error: "File is not valid JSON" };
  }
  const parsed = RoomPlanSchema.safeParse(unknown);
  if (!parsed.success) {
    return { error: `Plan failed validation: ${parsed.error.issues[0]?.message ?? "invalid"}` };
  }
  return { plan: parsed.data };
}

export function saveDraftToLocalStorage(plan: RoomPlan): { ok: boolean; quotaExceeded?: boolean } {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(plan));
    return { ok: true };
  } catch (e) {
    const quotaExceeded = e instanceof DOMException && e.name === "QuotaExceededError";
    return { ok: false, quotaExceeded };
  }
}

export function loadDraftFromLocalStorage(): RoomPlan | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = RoomPlanSchema.safeParse(JSON.parse(raw));
    // schemaVersion migration hook: future versions transform here before validating
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // private mode etc.; nothing to do
  }
}

export function downloadPlanJson(plan: RoomPlan): void {
  const blob = new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "room-plan.json";
  a.click();
  URL.revokeObjectURL(url);
}