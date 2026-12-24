import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import type { CatalogItem, PlacedFurniture, RoomPlan } from "@/types/room";
import { detectCollisions, roomCentroid } from "@/engine/geometry";
import { evaluateRoomDeterministic } from "@/engine/fengShuiRules";
import { ROOM_PRESETS, createRectangleRoom, type RoomPresetKey } from "@/engine/roomPresets";
import { decodePlanFromHash, loadDraftFromLocalStorage, saveDraftToLocalStorage } from "@/state/persistence";
import { nextInstanceId, useRoomStore } from "@/state/roomStore";
import { CatalogSidebar } from "@/components/CatalogSidebar";
import { CustomFurnitureModal, type CustomFurnitureDraft } from "@/components/CustomFurnitureModal";
import { RoomCanvas } from "@/components/RoomCanvas";
import { RoomContextPanel } from "@/components/RoomContextPanel";
import { FengShuiPanel } from "@/components/FengShuiPanel";
import { ShareExportModal } from "@/components/ShareExportModal";

function initialPlan(): RoomPlan {
  const fromHash = window.location.hash ? decodePlanFromHash(window.location.hash) : {};
  if (fromHash.plan) return fromHash.plan;
  return loadDraftFromLocalStorage() ?? createRectangleRoom();
}

function themeFromStorage(): "light" | "dark" {
  try {
    return localStorage.getItem("room-playground:theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function App() {
  const { state, actions } = useRoomStore(useMemo(() => initialPlan(), []));
  const { plan, selectedId, showClearances } = state;
  // Test hook: Konva renders to canvas, so e2e assertions read the live plan here.
  useEffect(() => {
    window.__rpPlan = plan;
  }, [plan]);
  const [theme, setTheme] = useState<"light" | "dark">(() => themeFromStorage());
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const stageRef = useRef<Konva.Stage | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("room-playground:theme", theme);
    } catch {
      // private mode; theme just won't persist
    }
  }, [theme]);

  // Autosave draft, debounced.
  useEffect(() => {
    const t = setTimeout(() => saveDraftToLocalStorage(plan), 500);
    return () => clearTimeout(t);
  }, [plan]);

  const collisions = useMemo(() => detectCollisions(plan), [plan]);
  const collisionIds = useMemo(() => new Set(collisions.map((c) => c.itemId)), [collisions]);
  const deterministic = useMemo(() => evaluateRoomDeterministic(plan), [plan]);

  const addCatalogItem = useCallback(
    (item: CatalogItem) => {
      const c = roomCentroid(plan);
      const instanceId = nextInstanceId();
      actions.addFurniture({
        instanceId,
        catalogId: item.id,
        label: item.name.split(",")[0]!,
        category: item.category,
        layer: item.layer,
        xMm: Math.round(c.x),
        yMm: Math.round(c.y),
        widthMm: item.widthMm,
        depthMm: item.depthMm,
        rotationDeg: 0,
        frontClearanceMm: item.defaultFrontClearanceMm,
      });
      actions.select(instanceId);
    },
    [actions, plan],
  );

  const addCustomItem = useCallback(
    (draft: CustomFurnitureDraft) => {
      const c = roomCentroid(plan);
      const item: PlacedFurniture = {
        instanceId: nextInstanceId(),
        catalogId: null,
        label: draft.label,
        category: draft.category,
        layer: draft.layer,
        xMm: Math.round(c.x),
        yMm: Math.round(c.y),
        widthMm: draft.widthMm,
        depthMm: draft.depthMm,
        rotationDeg: 0,
        frontClearanceMm: draft.frontClearanceMm,
      };
      actions.addFurniture(item);
      actions.select(item.instanceId);
      setShowCustomModal(false);
    },
    [actions, plan],
  );

  const applyPreset = useCallback(
    (key: RoomPresetKey) => {
      const preset = ROOM_PRESETS[key]();
      actions.setPlan({ ...preset, furniture: plan.furniture, context: plan.context, unitsDisplay: plan.unitsDisplay });
    },
    [actions, plan],
  );

  // Keyboard shortcuts; ignore while typing in form fields.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        setShowCustomModal(false);
        setShowShareModal(false);
        actions.select(null);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) actions.redo();
        else actions.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        actions.redo();
        return;
      }
      if (!selectedId) return;
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        actions.rotateFurniture(selectedId);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        actions.removeFurniture(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions, selectedId]);

  const selected = plan.furniture.find((f) => f.instanceId === selectedId) ?? null;

  return (
    <div className="app">
      <header className="toolbar">
        <span className="brand">Room Playground</span>
        <button onClick={actions.undo} disabled={state.past.length === 0} aria-label="Undo">
          Undo
        </button>
        <button onClick={actions.redo} disabled={state.future.length === 0} aria-label="Redo">
          Redo
        </button>
        <button onClick={() => selectedId && actions.rotateFurniture(selectedId)} disabled={!selected} aria-label="Rotate selected item 90 degrees">
          Rotate
        </button>
        <button onClick={() => selectedId && actions.removeFurniture(selectedId)} disabled={!selected} aria-label="Delete selected item">
          Delete
        </button>
        <button aria-pressed={snapEnabled} onClick={() => setSnapEnabled((s) => !s)}>
          Snap 50 mm
        </button>
        <button aria-pressed={showClearances} onClick={actions.toggleClearances}>
          Clearances
        </button>
        <span className="spacer" />
        {selected && <span className="small">Selected: {selected.label}</span>}
        <button onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))} aria-label="Toggle colour theme">
          {theme === "light" ? "Dark" : "Light"}
        </button>
        <button className="primary" onClick={() => setShowShareModal(true)}>
          Share / Export
        </button>
      </header>

      <CatalogSidebar units={plan.unitsDisplay} onAdd={addCatalogItem} onAddCustom={() => setShowCustomModal(true)} />

      <main className="canvas-wrap">
        <RoomCanvas
          plan={plan}
          selectedId={selectedId}
          collisionIds={collisionIds}
          showClearances={showClearances}
          snapEnabled={snapEnabled}
          dark={theme === "dark"}
          onSelect={actions.select}
          onMoveCommit={(id, x, y) => actions.updateFurniture(id, { xMm: x, yMm: y }, true)}
          onWallsChange={actions.setWalls}
          onStageReady={(stage) => {
            stageRef.current = stage;
          }}
        />
      </main>

      <div className="side">
        <RoomContextPanel
          plan={plan}
          onPreset={applyPreset}
          onContext={actions.setContext}
          onUnits={actions.setUnitsDisplay}
        />
        <FengShuiPanel plan={plan} deterministic={deterministic} onSelectItem={actions.select} />
      </div>

      {showCustomModal && (
        <CustomFurnitureModal onConfirm={addCustomItem} onCancel={() => setShowCustomModal(false)} />
      )}
      {showShareModal && (
        <ShareExportModal
          plan={plan}
          stageRef={stageRef}
          onImport={actions.setPlan}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </div>
  );
}
declare global {
  interface Window {
    /** Live plan snapshot for e2e assertions (Konva canvas is not DOM-inspectable). */
    __rpPlan?: RoomPlan;
  }
}
