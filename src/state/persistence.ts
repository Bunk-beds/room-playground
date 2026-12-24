import LZString from "lz-string";
import { closeWallLoop } from "@/engine/wallEdit";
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
  return { plan: { ...parsed.data, walls: closeWallLoop(parsed.data.walls) } };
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
    return parsed.success ? { ...parsed.data, walls: closeWallLoop(parsed.data.walls) } : null;
  } catch {
    return null;
  }
}

// --- Named boards ("My Boards") -------------------------------------------
// A board is a named, saved plan. The board you are editing is the draft;
// autosave keeps the stored copy in sync so every session has exactly one
// active board and nothing is ever silently lost.

export interface StoredBoard {
  id: string;
  name: string;
  updatedAt: number;
  plan: RoomPlan;
}

const BOARDS_KEY = "room-playground:boards";
const ACTIVE_KEY = "room-playground:active-board";

function readBoards(): StoredBoard[] {
  try {
    const raw = localStorage.getItem(BOARDS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (b): b is StoredBoard =>
          typeof b === "object" && b !== null && typeof (b as StoredBoard).id === "string" &&
          typeof (b as StoredBoard).name === "string" && typeof (b as StoredBoard).updatedAt === "number" &&
          RoomPlanSchema.safeParse((b as StoredBoard).plan).success,
      )
      .map((b) => ({ ...b, plan: { ...b.plan, walls: closeWallLoop(b.plan.walls) } }));
  } catch {
    return [];
  }
}

export function listBoards(): StoredBoard[] {
  return readBoards().sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getBoard(id: string | null): StoredBoard | null {
  if (!id) return null;
  return readBoards().find((b) => b.id === id) ?? null;
}

export function upsertBoard(board: StoredBoard): void {
  try {
    const rest = readBoards().filter((b) => b.id !== board.id);
    localStorage.setItem(BOARDS_KEY, JSON.stringify([board, ...rest]));
  } catch {
    // quota / private mode; in-memory state stays authoritative
  }
}

export function deleteBoard(id: string): void {
  try {
    localStorage.setItem(BOARDS_KEY, JSON.stringify(readBoards().filter((b) => b.id !== id)));
    if (getActiveBoardId() === id) setActiveBoardId(null);
  } catch {
    // ignore
  }
}

export function getActiveBoardId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveBoardId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // ignore
  }
}

export function newBoardId(): string {
  return `board-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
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