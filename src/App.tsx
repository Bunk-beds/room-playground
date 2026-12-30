import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Konva from "konva";
import type { CatalogItem, PlacedFurniture, RoomPlan } from "@/types/room";
import { detectCollisions } from "@/engine/geometry";
import { evaluateRoomDeterministic } from "@/engine/fengShuiRules";
import { scoreDeltaLabel } from "@/engine/scoreDelta";
import { findFreeSpot, wallGapMm } from "@/engine/placement";
import { ROOM_PRESETS, createRectangleRoom, type RoomPresetKey } from "@/engine/roomPresets";
import { floorCoverage, roomAreaMm2 } from "@/engine/measure";
import { DEFAULT_SKIRTING_MM, nearestWall, stopAtWall } from "@/engine/placement";
import { formatArea } from "@/engine/units";
import {
  deleteBoard,
  decodePlanFromHash,
  getActiveBoardId,
  getBoard,
  listBoards,
  newBoardId,
  setActiveBoardId,
  upsertBoard,
  type StoredBoard,
} from "@/state/persistence";
import { nudgePushesHistory } from "@/state/nudge";
import { nextInstanceId, useRoomStore } from "@/state/roomStore";
import { BoardsModal } from "@/components/BoardsModal";
import { CatalogSidebar } from "@/components/CatalogSidebar";
import { CustomFurnitureModal, type CustomFurnitureDraft } from "@/components/CustomFurnitureModal";
import { RoomCanvas } from "@/components/RoomCanvas";
const Room3DView = lazy(() => import("@/components/Room3DView"));
import { RoomContextPanel } from "@/components/RoomContextPanel";
import { ElementsPanel } from "@/components/ElementsPanel";
import { DesignPanel } from "@/components/DesignPanel";
import { SelectionBar } from "@/components/SelectionBar";
import { FengShuiPanel } from "@/components/FengShuiPanel";
import { ShareExportModal } from "@/components/ShareExportModal";
import { PrintView } from "@/components/PrintView";

function initialBoard(): StoredBoard {
  const fromHash = window.location.hash ? decodePlanFromHash(window.location.hash) : {};
  if (fromHash.plan) {
    // a shared link starts its own board instead of clobbering the active one
    const board: StoredBoard = { id: newBoardId(), name: "Shared board", updatedAt: Date.now(), plan: fromHash.plan };
    upsertBoard(board);
    setActiveBoardId(board.id);
    return board;
  }
  const active = getBoard(getActiveBoardId());
  if (active) return active;
  // first run: start a fresh rectangle room as the first board
  const board: StoredBoard = {
    id: newBoardId(),
    name: "Untitled board",
    updatedAt: Date.now(),
    plan: createRectangleRoom(),
  };
  upsertBoard(board);
  setActiveBoardId(board.id);
  return board;
}

function themeFromStorage(): "light" | "dark" {
  try {
    return localStorage.getItem("room-playground:theme") === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function App() {
  const [initial] = useState(() => initialBoard());
  const { state, actions } = useRoomStore(useMemo(() => initial.plan, []));
  const { plan, selectedId, showClearances } = state;
  const [boardId, setBoardId] = useState(initial.id);
  const [boardName, setBoardName] = useState(initial.name);
  const [boardsOpen, setBoardsOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [boardList, setBoardList] = useState<StoredBoard[]>(() => listBoards());
  // Test hook: Konva renders to canvas, so e2e assertions read the live plan here.
  useEffect(() => {
    window.__rpPlan = plan;
  }, [plan]);
  const [theme, setTheme] = useState<"light" | "dark">(() => themeFromStorage());
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [bayMode, setBayMode] = useState(false);
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [showGrid, setShowGrid] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pushToast = useCallback((msg: string) => {
    // coalesce an identical message into the existing newest toast instead of
    // stacking duplicates; its dismissal timer restarts from now. Distinct
    // messages keep their own timer: cancelling a shared ref here would strand
    // the earlier toast on screen forever.
    setToasts((t) => {
      const last = t[t.length - 1];
      const same = last !== undefined && last.msg === msg;
      if (same) {
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToasts((x) => x.filter((y) => y.id !== last.id)), 2400);
        return t;
      }
      const id = Date.now() + Math.random();
      setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 2400);
      return [...t.slice(-2), { id, msg }];
    });
  }, []);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [printImage, setPrintImage] = useState<string | null>(null);
  const [printNonce, setPrintNonce] = useState(0);
  const stageRef = useRef<Konva.Stage | null>(null);
  const lastNudgeAt = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("room-playground:theme", theme);
    } catch {
      // private mode; theme just won't persist
    }
  }, [theme]);

  // Autosave the active board, debounced.
  useEffect(() => {
    const t = setTimeout(() => upsertBoard({ id: boardId, name: boardName, updatedAt: Date.now(), plan }), 500);
    return () => clearTimeout(t);
  }, [plan, boardId, boardName]);

  const collisions = useMemo(() => detectCollisions(plan), [plan]);
  const collisionIds = useMemo(() => new Set(collisions.map((c) => c.itemId)), [collisions]);
  const deterministic = useMemo(() => evaluateRoomDeterministic(plan), [plan]);
  const statsText = useMemo(() => {
    const n = plan.furniture.length;
    return `${formatArea(plan.unitsDisplay, roomAreaMm2(plan))} · ${n} item${n === 1 ? "" : "s"} · ${Math.round(
      floorCoverage(plan) * 100,
    )}% covered`;
  }, [plan]);

  const addCatalogItem = useCallback(
    (item: CatalogItem) => {
      const spot = findFreeSpot(plan, item.widthMm, item.depthMm, item.layer, plan.design?.skirtingMm ?? undefined, plan.design);
      const instanceId = nextInstanceId();
      actions.addFurniture({
        instanceId,
        catalogId: item.id,
        label: item.name.split(",")[0]!,
        category: item.category,
        layer: item.layer,
        xMm: spot.xMm,
        yMm: spot.yMm,
        widthMm: item.widthMm,
        depthMm: item.depthMm,
        heightMm: item.heightMm ?? undefined,
        rotationDeg: 0,
        frontClearanceMm: item.defaultFrontClearanceMm,
      });
      actions.select(instanceId);
      setCatalogOpen(false);
      pushToast(`Added ${item.name.split(",")[0]}`);
    },
    [actions, plan, pushToast],
  );

  const addCustomItem = useCallback(
    (draft: CustomFurnitureDraft) => {
      const spot = findFreeSpot(plan, draft.widthMm, draft.depthMm, draft.layer, plan.design?.skirtingMm ?? undefined, plan.design);
      const item: PlacedFurniture = {
        instanceId: nextInstanceId(),
        catalogId: null,
        label: draft.label,
        category: draft.category,
        layer: draft.layer,
        xMm: spot.xMm,
        yMm: spot.yMm,
        widthMm: draft.widthMm,
        depthMm: draft.depthMm,
        rotationDeg: 0,
        frontClearanceMm: draft.frontClearanceMm,
      };
      actions.addFurniture(item);
      actions.select(item.instanceId);
      setShowCustomModal(false);
      pushToast(`Added ${draft.label}`);
    },
    [actions, plan, pushToast],
  );

  const applyPreset = useCallback(
    (key: RoomPresetKey) => {
      const preset = ROOM_PRESETS[key]();
      actions.setPlan({ ...preset, furniture: plan.furniture, context: plan.context, unitsDisplay: plan.unitsDisplay });
    },
    [actions, plan],
  );

  const refreshBoards = useCallback(() => setBoardList(listBoards()), []);
  const loadBoard = useCallback(
    (board: StoredBoard) => {
      actions.setPlan(board.plan);
      setBoardId(board.id);
      setBoardName(board.name);
      setActiveBoardId(board.id);
      setBoardsOpen(false);
    },
    [actions],
  );
  const newBoard = useCallback(() => {
    loadBoard({ id: newBoardId(), name: "Untitled board", updatedAt: Date.now(), plan: createRectangleRoom() });
  }, [loadBoard]);
  const renameBoard = useCallback(
    (id: string, name: string) => {
      if (id === boardId) setBoardName(name);
      const b = getBoard(id);
      if (b) upsertBoard({ ...b, name, updatedAt: Date.now() });
      refreshBoards();
    },
    [boardId, refreshBoards],
  );
  const removeBoard = useCallback(
    (id: string) => {
      deleteBoard(id);
      refreshBoards();
      if (id === boardId) {
        const next = listBoards()[0];
        if (next) loadBoard(next);
      }
    },
    [boardId, loadBoard, refreshBoards],
  );

  // Shared by the Ctrl/Cmd+D shortcut and the SelectionBar Duplicate button.
  const duplicateItem = useCallback(
    (item: PlacedFurniture) => {
      const spot = findFreeSpot(plan, item.widthMm, item.depthMm, item.layer, plan.design?.skirtingMm ?? undefined, plan.design);
      const copy = { ...item, instanceId: nextInstanceId(), xMm: spot.xMm, yMm: spot.yMm };
      actions.addFurniture(copy);
      actions.select(copy.instanceId);
      pushToast(`Duplicated ${item.label}`);
    },
    [actions, plan, pushToast],
  );

  // Keyboard shortcuts; ignore while typing in form fields.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        setShowCustomModal(false);
        setShowShareModal(false);
        setBoardsOpen(false);
        setCatalogOpen(false);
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
      const sel = plan.furniture.find((f) => f.instanceId === selectedId);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        if (sel) duplicateItem(sel);
        return;
      }
      const step = snapEnabled ? 50 : 10;
      const nudge: [number, number] | null =
        e.key === "ArrowUp" ? [0, -step] : e.key === "ArrowDown" ? [0, step] : e.key === "ArrowLeft" ? [-step, 0] : e.key === "ArrowRight" ? [step, 0] : null;
      if (nudge && sel) {
        e.preventDefault();
        const now = performance.now();
        const pushHistory = nudgePushesHistory(lastNudgeAt.current, now);
        lastNudgeAt.current = now;
        actions.updateFurniture(sel.instanceId, { xMm: sel.xMm + nudge[0], yMm: sel.yMm + nudge[1] }, pushHistory);
        return;
      }
      if (e.key.toLowerCase() === "r") {
        e.preventDefault();
        actions.rotateFurniture(selectedId);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        pushToast(`Removed ${sel?.label ?? "item"}`);
        actions.removeFurniture(selectedId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions, selectedId, plan.furniture, snapEnabled, pushToast, duplicateItem]);

  const selected = plan.furniture.find((f) => f.instanceId === selectedId) ?? null;

  // Pointer commits (2D/3D drag-move, 3D rotate) share this path so their
  // score change toasts. Button/keyboard rotate and arrow nudge deliberately
  // do not: they are discrete small steps or held repeats that would spam.
  // (Consistency gap for rotate buttons/handle logged in TODO backlog.)
  const commitFurniture = useCallback(
    (id: string, patch: Partial<PlacedFurniture>) => {
      const after = evaluateRoomDeterministic({
        ...plan,
        furniture: plan.furniture.map((f) => (f.instanceId === id ? { ...f, ...patch } : f)),
      }).ergonomics;
      actions.updateFurniture(id, patch, true);
      const label = scoreDeltaLabel(deterministic.ergonomics, after);
      if (label) pushToast(label);
    },
    [plan, deterministic, actions, pushToast],
  );

  // window.print runs after the print document has rendered. The nonce makes
  // a repeated print fire again even when the stage data URL is identical.
  useEffect(() => {
    if (printImage) window.print();
  }, [printImage, printNonce]);

  return (
    <>
      <div className="app">
      <header className="toolbar">
        <span className="brand">Room Playground</span>
        <input
          className="nav-title"
          aria-label="Board title"
          value={boardName}
          maxLength={60}
          onChange={(e) => setBoardName(e.target.value)}
          onBlur={() => {
            if (!boardName.trim()) setBoardName("Untitled board");
          }}
        />
        <button onClick={() => { refreshBoards(); setBoardsOpen(true); }} aria-label="My boards">
          My Boards
        </button>
        <span className="spacer" />
        <span className="nav-stats" aria-label="Room stats">{statsText}</span>
        {selected && <span className="small">Selected: {selected.label}</span>}
        <div className="view-seg" role="group" aria-label="View mode">
          <button aria-pressed={viewMode === "2d"} onClick={() => setViewMode("2d")}>
            2D Plan
          </button>
          <button aria-pressed={viewMode === "3d"} onClick={() => setViewMode("3d")}>
            3D View
          </button>
        </div>
        <button className="primary" onClick={() => setShowShareModal(true)}>
          Share / Export
        </button>
        <button onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))} aria-label="Toggle colour theme">
          {theme === "light" ? "Dark" : "Light"}
        </button>
      </header>

      <main className="canvas-wrap">
        <div className="rail rail-left" aria-label="Placement tools">
          <button aria-pressed={snapEnabled} onClick={() => setSnapEnabled((s) => !s)}>
            Snap
          </button>
          <button aria-pressed={showClearances} onClick={actions.toggleClearances}>
            Clearances
          </button>
          <button aria-pressed={showGrid} onClick={() => setShowGrid((g) => !g)}>
            Grid
          </button>
          <button
            aria-pressed={bayMode}
            title="When on, dragging a corner outward cuts an orthogonal bay. Off, dragging just moves the corner."
            onClick={() => setBayMode((b) => !b)}
          >
            Extend wall
          </button>
          <button onClick={() => setShowCustomModal(true)}>
            Custom item
          </button>
        </div>
        <div className="rail rail-right" aria-label="Board tools">
          <button onClick={actions.undo} disabled={state.past.length === 0} aria-label="Undo">
            Undo
          </button>
          <button onClick={actions.redo} disabled={state.future.length === 0} aria-label="Redo">
            Redo
          </button>
        </div>
        <button className="add-fab" onClick={() => setCatalogOpen(true)}>
          + Add furniture
        </button>
        {viewMode === "2d" ? (
          <RoomCanvas
            plan={plan}
            selectedId={selectedId}
            collisionIds={collisionIds}
            showClearances={showClearances}
            snapEnabled={snapEnabled}
            showGrid={showGrid}
            extendOnDrag={bayMode}
            dark={theme === "dark"}
            onSelect={actions.select}
            onMoveCommit={(id, x, y) => commitFurniture(id, { xMm: x, yMm: y })}
            onElementChange={actions.updateElement}
            onItemTransform={(id, patch) => actions.updateFurniture(id, patch, true)}
            onWallsChange={actions.setWalls}
            onStageReady={(stage) => {
              stageRef.current = stage;
            }}
          />
        ) : (
          <Suspense fallback={<div className="empty-hint">Loading 3D view…</div>}>
            <Room3DView
              plan={plan}
              selectedId={selectedId}
              snapEnabled={snapEnabled}
              dark={theme === "dark"}
              onSelect={actions.select}
              onMoveCommit={(id, x, y) => commitFurniture(id, { xMm: x, yMm: y })}
              onRotateCommit={(id, deg) => commitFurniture(id, { rotationDeg: deg })}
            />
          </Suspense>
        )}
        {selected && (
          <SelectionBar
            item={selected}
            units={plan.unitsDisplay}
            wallGapMm={wallGapMm(plan, selected)}
            onRotate={(delta) => actions.rotateFurniture(selected.instanceId, delta)}
            onSetRotation={(deg) => actions.updateFurniture(selected.instanceId, { rotationDeg: deg }, true)}
            onAlignWall={() => {
              const wall = nearestWall(plan, selected);
              if (!wall) return;
              const result = stopAtWall(
                selected,
                wall,
                plan.design?.skirtingMm ?? DEFAULT_SKIRTING_MM,
                plan.design,
              );
              actions.updateFurniture(selected.instanceId, result, true);
            }}
            onDuplicate={() => duplicateItem(selected)}
            onDelete={() => {
              const label = selected.label;
              actions.removeFurniture(selected.instanceId);
              pushToast(`Removed ${label}`);
            }}
          />
        )}
        {plan.furniture.length === 0 && (
          <div className="empty-hint">
            Your room is empty — press <b>+ Add furniture</b> to place something.
          </div>
        )}
      </main>

      {catalogOpen && (
        <div className="sheet-backdrop" onClick={() => setCatalogOpen(false)}>
          <div className="sheet" role="dialog" aria-label="Catalog sheet" onClick={(e) => e.stopPropagation()}>
            <button className="sheet-close" aria-label="Close catalog" onClick={() => setCatalogOpen(false)}>
              ✕
            </button>
            <CatalogSidebar units={plan.unitsDisplay} onAdd={addCatalogItem} onAddCustom={() => setShowCustomModal(true)} />
          </div>
        </div>
      )}

      <div className="side">
        <RoomContextPanel
          plan={plan}
          onPreset={applyPreset}
          onContext={actions.setContext}
          onUnits={actions.setUnitsDisplay}
        />
        <DesignPanel plan={plan} onDesign={actions.setDesign} />
        <ElementsPanel
          plan={plan}
          selectedId={selectedId}
          onSelect={actions.select}
          onAddElement={actions.addElement}
          onUpdateElement={actions.updateElement}
          onRemoveElement={actions.removeElement}
        />
        <FengShuiPanel plan={plan} deterministic={deterministic} onSelectItem={actions.select} />
      </div>

      {showCustomModal && (
        <CustomFurnitureModal onConfirm={addCustomItem} onCancel={() => setShowCustomModal(false)} />
      )}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.msg}
          </div>
        ))}
      </div>
      {boardsOpen && (
        <BoardsModal
          boards={boardList}
          activeId={boardId}
          onLoad={loadBoard}
          onNew={newBoard}
          onRename={renameBoard}
          onDelete={removeBoard}
          onClose={() => setBoardsOpen(false)}
        />
      )}
      {showShareModal && (
        <ShareExportModal
          plan={plan}
          stageRef={stageRef}
          onImport={actions.setPlan}
          onPrint={(image) => {
            setPrintImage(image);
            setPrintNonce((n) => n + 1);
            setShowShareModal(false);
          }}
          onClose={() => setShowShareModal(false)}
        />
      )}
      </div>
      {printImage && <PrintView title={boardName} plan={plan} image={printImage} />}
    </>
  );
}
declare global {
  interface Window {
    /** Live plan snapshot for e2e assertions (Konva canvas is not DOM-inspectable). */
    __rpPlan?: RoomPlan;
    /** Live canvas transform for e2e coordinate math. */
    __rpView?: { scale: number; x: number; y: number };
  }
}
