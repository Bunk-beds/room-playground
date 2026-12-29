import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Circle, Stage, Layer, Group, Rect, Line, Text } from "react-konva";
import Konva from "konva";
import { SceneCanvas } from "konva/lib/Canvas";
import type { ArchitecturalElement, PlacedFurniture, RoomPlan, RoomWall } from "@/types/room";
import { nearestObstacleGap, nearestWallGap, roomAreaMm2 } from "@/engine/measure";
import {
  doorSwingPolygon,
  pillarPolygon,
  pointInRoom,
  radiatorPolygon,
  roomCentroid,
  wallSpan,
  type Pt,
} from "@/engine/geometry";
import {
  clampWallOffset,
  normalizeDeg,
  resizeAlongWall,
  snapAngleDeg,
} from "@/engine/elementEdit";
import { addVertexAt, extendVertexBay, moveVertex, moveWall, removeVertexAt, roomVertices, setWallLength, snapVertexOrtho, wallLengthMm } from "@/engine/wallEdit";
import { snapFurniturePosition, type SnapGuide } from "@/engine/snap";
import { clampPlacedFurniture, DEFAULT_SKIRTING_MM } from "@/engine/placement";
import { displayToMm, formatArea, formatDimension } from "@/engine/units";
import { FurnitureShape } from "./FurnitureArt";

const PALETTES = {
  light: {
    roomFill: "#ffffff",
    wall: "#3d3a33",
    label: "#6d675c",
    window: "#5b8db8",
    radiator: "#c98a7d",
    pillar: "#8a857a",
    swing: "rgba(15, 107, 92, 0.12)",
    swingStroke: "#0f6b5c",
    select: "#0f6b5c",
    collision: "#b3402e",
    ink: "#23211c",
    front: "#0f6b5c",
    base: "#efe9dd",
    grid: "rgba(35, 33, 28, 0.14)",
    gapWall: "#0f6b5c",
    gapItem: "#9a6b12",
    pill: "rgba(255, 255, 255, 0.85)",
    pillStroke: "rgba(35, 33, 28, 0.3)",
    cat: {
      bed: "#dbe7f0",
      wardrobe: "#e8dcc8",
      desk: "#dfe8dd",
      sofa: "#f0e0d8",
      table: "#eae4d2",
      chair: "#e2e6ea",
      mirror: "#d8ecef",
      storage: "#e6e0ea",
      nightstand: "#ece4d8",
      rug: "#e9e5da",
      other: "#e4e4e4",
    } as Record<string, string>,
  },
  dark: {
    roomFill: "#2a2823",
    wall: "#c9c4b8",
    label: "#a09a8d",
    window: "#7fb2d9",
    radiator: "#a05f52",
    pillar: "#6b665c",
    swing: "rgba(63, 164, 146, 0.15)",
    swingStroke: "#3fa492",
    select: "#3fa492",
    collision: "#e0705c",
    ink: "#ece9e1",
    front: "#3fa492",
    base: "#35312a",
    grid: "rgba(236, 233, 225, 0.14)",
    gapWall: "#3fa492",
    gapItem: "#d9a441",
    pill: "rgba(18, 17, 14, 0.88)",
    pillStroke: "rgba(236, 233, 225, 0.35)",
    cat: {
      bed: "#2c3e50",
      wardrobe: "#4a3f2e",
      desk: "#33452f",
      sofa: "#4d3a30",
      table: "#46402c",
      chair: "#3a4148",
      mirror: "#2f4a4d",
      storage: "#443a4d",
      nightstand: "#4a4234",
      rug: "#3d3a30",
      other: "#3c3c3c",
    } as Record<string, string>,
  },
};

interface View {
  scale: number;
  x: number;
  y: number;
}

interface RoomCanvasProps {
  plan: RoomPlan;
  selectedId: string | null;
  collisionIds: Set<string>;
  showClearances: boolean;
  snapEnabled: boolean;
  showGrid: boolean;
  extendOnDrag: boolean;
  dark: boolean;
  onSelect: (id: string | null) => void;
  onMoveCommit: (id: string, x: number, y: number) => void;
  onElementChange: (id: string, patch: Partial<ArchitecturalElement>) => void;
  onItemTransform: (id: string, patch: Partial<PlacedFurniture>) => void;
  onWallsChange: (walls: RoomWall[]) => void;
  onStageReady?: (stage: Konva.Stage | null) => void;
}

const flat = (pts: Pt[]) => pts.flatMap((p) => [p.x, p.y]);

export function RoomCanvas({
  plan,
  selectedId,
  collisionIds,
  showClearances,
  snapEnabled,
  showGrid,
  extendOnDrag,
  dark,
  onSelect,
  onMoveCommit,
  onElementChange,
  onItemTransform,
  onWallsChange,
  onStageReady,
}: RoomCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const layerRef = useRef<Konva.Layer | null>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>({ scale: 0.1, x: 0, y: 0 });
  useEffect(() => {
    window.__rpView = view;
  }, [view]);
  // round mm length that renders ~60-140px at the current zoom
  const scaleBarMm = useMemo(() => {
    // largest round distance that still fits the ~140px bar slot
    for (const c of [2000, 1000, 500, 200, 100]) if (c * view.scale <= 140) return c;
    return 100;
  }, [view.scale]);
  const [editingWallId, setEditingWallId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [selectedVertex, setSelectedVertex] = useState<Pt | null>(null);
  const [liveWalls, setLiveWalls] = useState<RoomWall[] | null>(null);
  const [liveItemPos, setLiveItemPos] = useState<{ id: string; xMm: number; yMm: number } | null>(null);
  const [liveEl, setLiveEl] = useState<{ id: string; patch: Partial<ArchitecturalElement> } | null>(null);
  const [liveTransform, setLiveTransform] = useState<{ id: string; patch: Partial<PlacedFurniture> } | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [hoverWallId, setHoverWallId] = useState<string | null>(null);
  const [hoverVertexIdx, setHoverVertexIdx] = useState<number | null>(null);
  const vertexDragRef = useRef<{ basePlan: RoomPlan; from: Pt } | null>(null);
  const wallDragRef = useRef<{ basePlan: RoomPlan; wallId: string; startMm: Pt; dx: number; dy: number } | null>(null);
  const elDragRef = useRef<{
    id: string;
    kind: "move" | "start" | "end" | "pillar";
    startMm: Pt;
    baseOffset: number;
    baseWidth: number;
    baseX: number;
    baseY: number;
    last: Partial<ArchitecturalElement>;
  } | null>(null);
  const xfDragRef = useRef<{ id: string; last: Partial<PlacedFurniture>; anchor: { x: number; y: number } } | null>(null);
  const panRef = useRef<{ startX: number; startY: number; viewX: number; viewY: number; moved: boolean } | null>(null);
  const pal = dark ? PALETTES.dark : PALETTES.light;
  // Without a design key, keep the theme's schematic look; user colors win when present.
  const design = plan.design;
  const floorFill = design?.floorColor ?? pal.roomFill;
  const wallStroke = design?.wallColor ?? pal.wall;
  const windowStroke = design?.windowFrame ?? pal.window;
  const doorStroke = design?.doorColor ?? pal.wall;
  const displayPlan = useMemo(() => {
    if (!liveWalls && !liveEl) return plan;
    return {
      ...plan,
      walls: liveWalls ?? plan.walls,
      architecturalElements: liveEl
        ? plan.architecturalElements.map((e) => (e.id === liveEl.id ? { ...e, ...liveEl.patch } : e))
        : plan.architecturalElements,
    };
  }, [plan, liveWalls, liveEl]);

  const bounds = useMemo(() => {
    const pts = plan.walls.flatMap((w) => [w.startMm, w.endMm]);
    const minX = Math.min(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxX = Math.max(...pts.map((p) => p.x));
    const maxY = Math.max(...pts.map((p) => p.y));
    return { minX, minY, maxX, maxY };
  }, [plan.walls]);

  const fit = useCallback(() => {
    const bw = bounds.maxX - bounds.minX || 1;
    const bh = bounds.maxY - bounds.minY || 1;
    const pad = 520; // room for wall-length labels drawn outside the walls
    const scale = Math.min(size.w / (bw + pad * 2), size.h / (bh + pad * 2));
    setView({
      scale,
      x: size.w / 2 - ((bounds.minX + bounds.maxX) / 2) * scale,
      y: size.h / 2 - ((bounds.minY + bounds.maxY) / 2) * scale,
    });
  }, [bounds, size.w, size.h]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    // Safari on macOS zooms the whole page on trackpad pinch and fires `gesture*`
    // events instead of wheel; block that so pinching over the canvas never
    // blows up the UI (items "get really big") while dragging/navigating.
    const preventGesture = (e: Event) => e.preventDefault();
    el.addEventListener("gesturestart", preventGesture);
    el.addEventListener("gesturechange", preventGesture);
    return () => {
      ro.disconnect();
      el.removeEventListener("gesturestart", preventGesture);
      el.removeEventListener("gesturechange", preventGesture);
    };
  }, []);

  // Refit when the room topology changes (preset/board switch, add/remove vertex),
  // not when dragging a wall or vertex — keeps the camera steady while reshaping.
  const geomKey = plan.walls.map((w) => w.wallId).join("|");
  useEffect(() => {
    // Refitting the viewport when the room shape or container changes is a deliberate
    // sync of user-adjustable view state; it runs once per geometry change, not per edit.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geomKey, size.w, size.h]);

  useEffect(() => {
    onStageReady?.(stageRef.current);
  }, [onStageReady]);

  // Chromium's GPU-backed 2D canvas can stop clearing between frames on Linux
  // (stale pixels pile up as ghost trails while zooming/dragging). Force the
  // scene canvas onto the CPU-backed path there; other platforms keep the GPU.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    if (/Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)) {
      const old = layer.getCanvas();
      const pixelRatio = old.getPixelRatio();
      const fresh = new SceneCanvas({
        width: old.getWidth() / pixelRatio,
        height: old.getHeight() / pixelRatio,
        pixelRatio,
        willReadFrequently: true,
      });
      old._canvas.replaceWith(fresh._canvas);
      layer.canvas = fresh;
      layer.draw();
    }
  }, []);

  const onWheel = useCallback((e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const direction = e.evt.deltaY > 0 ? -1 : 1;
    setView((v) => {
      const newScale = Math.min(2, Math.max(0.02, v.scale * (direction > 0 ? 1.1 : 1 / 1.1)));
      const mx = (pointer.x - v.x) / v.scale;
      const my = (pointer.y - v.y) / v.scale;
      return { scale: newScale, x: pointer.x - mx * newScale, y: pointer.y - my * newScale };
    });
  }, []);

  const onMouseDown = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    if (e.target !== stageRef.current) return;
    panRef.current = {
      startX: e.evt.clientX,
      startY: e.evt.clientY,
      viewX: view.x,
      viewY: view.y,
      moved: false,
    };
  }, [view.x, view.y]);

  const onMouseMove = useCallback((e: Konva.KonvaEventObject<MouseEvent>) => {
    const pan = panRef.current;
    if (!pan) return;
    const dx = e.evt.clientX - pan.startX;
    const dy = e.evt.clientY - pan.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) pan.moved = true;
    setView((v) => ({ ...v, x: pan.viewX + dx, y: pan.viewY + dy }));
  }, []);

  const onMouseUp = useCallback(() => {
    const pan = panRef.current;
    panRef.current = null;
    if (pan && !pan.moved) onSelect(null);
  }, [onSelect]);

  const snap = (v: number) => (snapEnabled ? Math.round(v / 50) * 50 : Math.round(v));
  const centroid = roomCentroid(displayPlan);

  const toMm = (p: { x: number; y: number }): Pt => ({
    x: (p.x - view.x) / view.scale,
    y: (p.y - view.y) / view.scale,
  });

  const setCursor = (c: string) => {
    const el = stageRef.current?.container();
    if (el) el.style.cursor = c;
  };
  const pointerMm = (): Pt | null => {
    const p = stageRef.current?.getPointerPosition();
    return p ? toMm(p) : null;
  };

  // --- architectural element manipulation (task-6) -------------------------
  const selectedElement = plan.architecturalElements.find((e) => e.id === selectedId) ?? null;

  const startElDrag = (el: ArchitecturalElement, kind: "move" | "start" | "end" | "pillar") => {
    const p = pointerMm();
    if (!p) return;
    elDragRef.current = {
      id: el.id,
      kind,
      startMm: p,
      baseOffset: el.offsetMm ?? 0,
      baseWidth: el.widthMm,
      baseX: el.xMm ?? 0,
      baseY: el.yMm ?? 0,
      last: {},
    };
    if (el.id !== selectedId) onSelect(el.id);
    setCursor("grabbing");
  };

  const onElDragMove = (node: Konva.Node) => {
    const d = elDragRef.current;
    const p = pointerMm();
    if (!d || !p) return;
    const el = displayPlan.architecturalElements.find((x) => x.id === d.id);
    if (!el) return;
    if (d.kind === "pillar") {
      const patch = {
        xMm: Math.round(d.baseX + snap(p.x - d.startMm.x)),
        yMm: Math.round(d.baseY + snap(p.y - d.startMm.y)),
      };
      d.last = patch;
      setLiveEl({ id: d.id, patch });
      node.position({ x: 0, y: 0 });
      return;
    }
    const wall = displayPlan.walls.find((w) => w.wallId === el.wallId);
    if (!wall) return;
    const len = wallLengthMm(wall);
    const u = { x: (wall.endMm.x - wall.startMm.x) / (len || 1), y: (wall.endMm.y - wall.startMm.y) / (len || 1) };
    let patch: Partial<ArchitecturalElement>;
    if (d.kind === "move") {
      const dragDist = (p.x - d.startMm.x) * u.x + (p.y - d.startMm.y) * u.y;
      const raw = d.baseOffset + dragDist;
      patch = { offsetMm: Math.round(clampWallOffset(snapEnabled ? snap(raw) : raw, d.baseWidth, len)) };
    } else {
      const t = (p.x - wall.startMm.x) * u.x + (p.y - wall.startMm.y) * u.y;
      patch = resizeAlongWall(d.baseOffset, d.baseWidth, len, d.kind, snapEnabled ? snap(t) : t);
    }
    d.last = patch;
    setLiveEl({ id: d.id, patch });
    node.position({ x: 0, y: 0 });
  };

  const onElDragEnd = (node: Konva.Node) => {
    const d = elDragRef.current;
    elDragRef.current = null;
    node.position({ x: 0, y: 0 });
    setLiveEl(null);
    setCursor("");
    if (d && Object.keys(d.last).length > 0) onElementChange(d.id, d.last);
  };

  // --- furniture rotate handle (task-6; edge resize handles removed per UX directive) ---
  const startFurnDrag = (item: PlacedFurniture, node: Konva.Node) => {
    // anchor = the badge's prop position; Konva's drag moves it, we snap it back
    // each frame so the disc stays welded above the item.
    xfDragRef.current = { id: item.instanceId, last: {}, anchor: { x: node.x(), y: node.y() } };
    setCursor("grabbing");
  };

  const onFurnDragMove = (node: Konva.Node, shift: boolean) => {
    const d = xfDragRef.current;
    const p = pointerMm();
    if (!d || !p) return;
    const item = plan.furniture.find((f) => f.instanceId === d.id);
    if (!item) return;
    const vx = p.x - item.xMm;
    const vy = p.y - item.yMm;
    // badge orbits the item center; snapAngleDeg gives the 15° magnetic snap,
    // unless Shift is held (fine mode: free 1° increments, no magnetic stick)
    const raw = (Math.atan2(vx, -vy) * 180) / Math.PI;
    const deg = normalizeDeg(shift ? raw : snapAngleDeg(raw));
    d.last = { rotationDeg: Math.round(deg) };
    setLiveTransform({ id: d.id, patch: d.last });
    node.position(d.anchor);
  };

  const onFurnDragEnd = (node: Konva.Node) => {
    const d = xfDragRef.current;
    xfDragRef.current = null;
    if (d) node.position(d.anchor);
    setLiveTransform(null);
    setCursor("");
    if (d && Object.keys(d.last).length > 0) onItemTransform(d.id, d.last);
  };

  const shownItems = (items: PlacedFurniture[]) =>
    liveTransform ? items.map((f) => (f.instanceId === liveTransform.id ? { ...f, ...liveTransform.patch } : f)) : items;

  const commitWallLength = () => {
    if (!editingWallId) return;
    const value = Number(editValue);
    if (Number.isFinite(value) && value > 0) {
      const mm = displayToMm(value, plan.unitsDisplay);
      onWallsChange(setWallLength(plan, editingWallId, mm));
    }
    setEditingWallId(null);
  };

  const startLengthEdit = (wallId: string) => {
    const w = plan.walls.find((x) => x.wallId === wallId);
    if (!w) return;
    const len = wallLengthMm(w);
    const inUnits = plan.unitsDisplay === "m" ? len / 1000 : plan.unitsDisplay === "cm" ? len / 10 : len / 25.4;
    setEditValue(String(Math.round(inUnits * 10) / 10));
    setEditingWallId(wallId);
  };

  const addVertexOnWall = (wallId: string) => {
    const stage = stageRef.current;
    if (!stage) return;
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const walls = addVertexAt(plan, wallId, toMm(pointer));
    if (walls) {
      setSelectedVertex(null);
      onWallsChange(walls);
    }
  };

  const vertices = roomVertices(displayPlan);
  const selectedVertexLive = selectedVertex && vertices.some((v) => Math.abs(v.x - selectedVertex.x) <= 0.5 && Math.abs(v.y - selectedVertex.y) <= 0.5);

  const editingWall = editingWallId ? displayPlan.walls.find((w) => w.wallId === editingWallId) : undefined;
  const editLabelPos = useMemo(() => {
    if (!editingWall) return null;
    const mid = { x: (editingWall.startMm.x + editingWall.endMm.x) / 2, y: (editingWall.startMm.y + editingWall.endMm.y) / 2 };
    const dir = { x: mid.x - centroid.x, y: mid.y - centroid.y };
    const dl = Math.hypot(dir.x, dir.y) || 1;
    const mm = { x: mid.x + (dir.x / dl) * 320, y: mid.y + (dir.y / dl) * 320 };
    return { x: mm.x * view.scale + view.x, y: mm.y * view.scale + view.y };
  }, [editingWall, centroid.x, centroid.y, view.scale, view.x, view.y]);

  const roomPoints = displayPlan.walls.flatMap((w) => [w.startMm.x, w.startMm.y]);
  const floorItems = plan.furniture.filter((f) => f.layer === "floor");
  const obstacleItems = plan.furniture.filter((f) => f.layer === "obstacle");

  // Label pills: truncate to one line, and drop a label when it would sit on
  // top of an already-placed label. The selected item wins ties; otherwise the
  // earlier item in plan order keeps its label.
  // ponytail: axis-aligned boxes, rotation ignored — exact AABBs need SAT for
  // arbitrary angles; 0/90 deg (the common case) is unaffected.
  const labels = useMemo(() => {
    type Box = { x: number; y: number; hw: number; hh: number };
    // The pill must never overflow the item outline: on narrow items the font
    // shrinks and the text truncates further so the pill always fits inside.
    const candidates = plan.furniture.flatMap((item) => {
      const fitW = Math.min(item.widthMm, item.depthMm);
      const fs = Math.min(120, fitW / 3.2);
      const maxChars = Math.floor((fitW - 44) / (fs * 0.6));
      if (maxChars < 4) return [];
      let text = item.label.length > 26 ? `${item.label.slice(0, 24).trimEnd()}…` : item.label;
      if (text.length > maxChars) text = `${text.slice(0, maxChars - 1).trimEnd()}…`;
      const pw = text.length * fs * 0.6 + 44;
      const fh = fs * 1.5;
      return [{ item, text, fs, pw, fh, selected: item.instanceId === selectedId }];
    });
    // selected first, then plan order
    const ordered = candidates
      .map((c, i) => ({ c, i }))
      .sort((a, b) => Number(b.c.selected) - Number(a.c.selected) || a.i - b.i);
    const placed: Box[] = [];
    const out = new Map<string, { text: string; fs: number; pw: number; fh: number }>();
    for (const { c } of ordered) {
      const box = { x: c.item.xMm, y: c.item.yMm, hw: c.pw / 2, hh: c.fh / 2 };
      if (placed.some((t) => Math.abs(t.x - box.x) < t.hw + box.hw && Math.abs(t.y - box.y) < t.hh + box.hh))
        continue;
      placed.push(box);
      out.set(c.item.instanceId, { text: c.text, fs: c.fs, pw: c.pw, fh: c.fh });
    }
    return out;
  }, [plan.furniture, selectedId]);

  const [hoverId, setHoverId] = useState<string | null>(null);
  const addedSeen = useRef<Set<string>>(new Set());
  const selectedItem = plan.furniture.find((f) => f.instanceId === selectedId) ?? null;
  const activeItem = useMemo(() => {
    if (!selectedItem) return null;
    let it = selectedItem;
    if (liveItemPos && liveItemPos.id === it.instanceId) {
      it = { ...it, xMm: liveItemPos.xMm, yMm: liveItemPos.yMm };
    }
    if (liveTransform && liveTransform.id === it.instanceId) {
      it = { ...it, ...liveTransform.patch };
    }
    return it;
  }, [selectedItem, liveItemPos, liveTransform]);
  const wallGap = useMemo(() => (activeItem ? nearestWallGap(displayPlan, activeItem) : null), [displayPlan, activeItem]);
  const obstacleGap = useMemo(
    () => (activeItem ? nearestObstacleGap(displayPlan, activeItem) : null),
    [displayPlan, activeItem],
  );

  const renderFurniture = (item: PlacedFurniture) => {
    const selected = item.instanceId === selectedId;
    const hovered = item.instanceId === hoverId;
    const lab = labels.get(item.instanceId);
    const collided = collisionIds.has(item.instanceId);
    const isRug = item.category === "rug" || item.layer === "floor";
    const fill = pal.cat[item.category] ?? pal.cat.other!;
    return (
      <Group
        key={item.instanceId}
        x={item.xMm}
        y={item.yMm}
        rotation={item.rotationDeg}
        scaleX={hovered && !selected ? 1.03 : 1}
        scaleY={hovered && !selected ? 1.03 : 1}
        draggable
        ref={(node) => {
          // scale-in once per placement; later renders must not restart it
          if (node && !addedSeen.current.has(item.instanceId)) {
            addedSeen.current.add(item.instanceId);
            const tween = node as unknown as Konva.Node;
            tween.setAttrs({ scaleX: 0.55, scaleY: 0.55, opacity: 0 });
            tween.to({ scaleX: 1, scaleY: 1, opacity: 1, duration: 0.16, easing: Konva.Easings.EaseOut });
          }
        }}
        onClick={(e) => {
          e.cancelBubble = true;
          onSelect(item.instanceId);
        }}
        onTap={(e) => {
          e.cancelBubble = true;
          onSelect(item.instanceId);
        }}
        onMouseEnter={() => {
          setHoverId(item.instanceId);
          const c = stageRef.current?.container();
          if (c) c.style.cursor = "grab";
        }}
        onMouseLeave={() => {
          setHoverId((h) => (h === item.instanceId ? null : h));
          const c = stageRef.current?.container();
          if (c) c.style.cursor = "";
        }}
        onDragStart={() => {
          if (!selected) onSelect(item.instanceId);
          const c = stageRef.current?.container();
          if (c) c.style.cursor = "grabbing";
        }}
        onDragMove={(e) => {
          const snapped = snapFurniturePosition(displayPlan, item, e.target.x(), e.target.y(), { snapEnabled });
          setSnapGuides(snapped.guides);
          setLiveItemPos({ id: item.instanceId, xMm: snapped.xMm, yMm: snapped.yMm });
        }}
        onDragEnd={(e) => {
          const node = e.target;
          const c = stageRef.current?.container();
          if (c) c.style.cursor = "";
          setSnapGuides([]);
          const snapped = snapFurniturePosition(displayPlan, item, node.x(), node.y(), { snapEnabled });
          // drag-commit only: live drag keeps the unclamped (ghost) position
          const clamped = clampPlacedFurniture(
            { ...item, xMm: snapped.xMm, yMm: snapped.yMm },
            displayPlan,
            displayPlan.design?.skirtingMm ?? DEFAULT_SKIRTING_MM,
            // Slope-aware silhouette when a slanted house is configured.
            displayPlan.design,
          );
          const tx = clamped.xMm;
          const ty = clamped.yMm;
          if (Math.abs(tx - node.x()) < 1 && Math.abs(ty - node.y()) < 1) {
            setLiveItemPos(null);
            onMoveCommit(item.instanceId, tx, ty);
            return;
          }
          // glide the last snap step instead of jumping
          node.to({
            x: tx,
            y: ty,
            duration: 0.14,
            easing: Konva.Easings.EaseOut,
            onFinish: () => {
              setLiveItemPos(null);
              onMoveCommit(item.instanceId, tx, ty);
            },
          });
        }}
      >
        {showClearances && item.frontClearanceMm > 0 && !isRug && (
          <Rect
            x={-item.widthMm / 2}
            y={item.depthMm / 2}
            width={item.widthMm}
            height={item.frontClearanceMm}
            fill="transparent"
            stroke={pal.swingStroke}
            dash={[60, 40]}
            strokeWidth={20}
            opacity={0.5}
            listening={false}
          />
        )}
        <Rect
          x={-item.widthMm / 2}
          y={-item.depthMm / 2}
          width={item.widthMm}
          height={item.depthMm}
          fill={fill}
          opacity={isRug ? 0.55 : 1}
          shadowColor={hovered ? pal.ink : undefined}
          shadowBlur={hovered ? 18 : 0}
          shadowOpacity={hovered ? 0.3 : 0}
          shadowOffsetY={hovered ? 8 : 0}
          stroke={collided ? pal.collision : selected ? pal.select : pal.wall}
          strokeWidth={collided || selected ? 45 : isRug ? 25 : 20}
          dash={isRug ? [80, 50] : undefined}
          cornerRadius={20}
        />
        <FurnitureShape
          category={item.category}
          widthMm={item.widthMm}
          depthMm={item.depthMm}
          stroke={pal.wall}
          frontColor={pal.front}
        />
        {/* front edge marker: semantic front is local +y */}
        <Line
          points={[-item.widthMm / 2 + 40, item.depthMm / 2 - 20, item.widthMm / 2 - 40, item.depthMm / 2 - 20]}
          stroke={pal.front}
          strokeWidth={35}
          opacity={0.8}
          listening={false}
        />
        {lab && (
          <Group listening={false}>
            <Rect
              x={-lab.pw / 2}
              y={-lab.fh / 2}
              width={lab.pw}
              height={lab.fh}
              cornerRadius={10}
              fill={pal.pill}
              stroke={pal.pillStroke}
              strokeWidth={3}
            />
            <Text
              text={lab.text}
              x={-lab.pw / 2 + 14}
              y={0}
              verticalAlign="middle"
              fontSize={lab.fs}
              fill={pal.ink}
              listening={false}
            />
          </Group>
        )}
        {selected && (
          <Group>
            {/* rotation badge above the back edge; drag orbits the item center */}
            <Line
              points={[0, -item.depthMm / 2, 0, -(item.depthMm / 2 + 220)]}
              stroke={pal.select}
              strokeWidth={20}
              opacity={0.7}
              listening={false}
            />
            <Circle
              x={0}
              y={-(item.depthMm / 2 + 330)}
              radius={110}
              fill={pal.select}
              shadowColor="#000000"
              shadowBlur={10}
              shadowOpacity={0.3}
              shadowOffsetY={3}
              hitStrokeWidth={80}
              draggable
              onMouseEnter={() => setCursor("grab")}
              onMouseLeave={() => setCursor("")}
              onClick={(e) => {
                e.cancelBubble = true;
              }}
              onTap={(e) => {
                e.cancelBubble = true;
              }}
              onDragStart={(e) => {
                e.cancelBubble = true;
                startFurnDrag(item, e.target);
              }}
              onDragMove={(e) => {
                e.cancelBubble = true;
                onFurnDragMove(e.target, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                e.cancelBubble = true;
                onFurnDragEnd(e.target);
              }}
            />
            <Text
              x={-110}
              y={-(item.depthMm / 2 + 440)}
              width={220}
              height={220}
              text="↻"
              fontSize={150}
              fill="#ffffff"
              align="center"
              verticalAlign="middle"
              listening={false}
            />
            {/* live angle readout while the badge is being dragged; counter-rotated
                so the number stays upright as the item turns */}
            {liveTransform && liveTransform.id === item.instanceId && (
              <Group listening={false} x={250} y={-(item.depthMm / 2 + 330)} rotation={-item.rotationDeg}>
                <Rect
                  x={0}
                  y={-45}
                  width={180}
                  height={90}
                  cornerRadius={12}
                  fill={pal.pill}
                  stroke={pal.pillStroke}
                  strokeWidth={3}
                />
                <Text
                  x={0}
                  y={-45}
                  width={180}
                  height={90}
                  text={`${Math.round(item.rotationDeg)}°`}
                  fontSize={52}
                  fill={pal.ink}
                  align="center"
                  verticalAlign="middle"
                  listening={false}
                />
              </Group>
            )}
          </Group>
        )}
      </Group>
    );
  };

  const renderElement = (el: ArchitecturalElement) => {
    const selected = el.id === selectedId;
    if (el.type === "pillar") {
      const poly = pillarPolygon(el);
      if (!poly) return null;
      return (
        <Line
          key={el.id}
          points={flat(poly)}
          closed
          fill={pal.pillar}
          stroke={selected ? pal.select : pal.wall}
          strokeWidth={selected ? 40 : 20}
          draggable
          onClick={(e) => {
            e.cancelBubble = true;
            onSelect(el.id);
          }}
          onTap={(e) => {
            e.cancelBubble = true;
            onSelect(el.id);
          }}
          onMouseEnter={() => setCursor("grab")}
          onMouseLeave={() => setCursor("")}
          onDragStart={() => startElDrag(el, "pillar")}
          onDragMove={(e) => onElDragMove(e.target)}
          onDragEnd={(e) => onElDragEnd(e.target)}
        />
      );
    }
    const span = wallSpan(displayPlan, el);
    if (!span) return null;
    // Generous invisible hit area so thin elements are grabbable; a double
    // click passes through to wall splitting, exactly like the wall itself.
    const hit = (
      <Line
        points={[span.start.x, span.start.y, span.end.x, span.end.y]}
        stroke="rgba(0,0,0,0)"
        strokeWidth={1}
        hitStrokeWidth={260}
        draggable
        onClick={(e) => {
          e.cancelBubble = true;
          onSelect(el.id);
        }}
        onTap={(e) => {
          e.cancelBubble = true;
          onSelect(el.id);
        }}
        onDblClick={() => addVertexOnWall(el.wallId ?? "")}
        onDoubleTap={() => addVertexOnWall(el.wallId ?? "")}
        onMouseEnter={() => setCursor("grab")}
        onMouseLeave={() => setCursor("")}
        onDragStart={() => startElDrag(el, "move")}
        onDragMove={(e) => onElDragMove(e.target)}
        onDragEnd={(e) => onElDragEnd(e.target)}
      />
    );
    const highlight = selected && (
      <Line
        points={[span.start.x, span.start.y, span.end.x, span.end.y]}
        stroke={pal.select}
        strokeWidth={150}
        opacity={0.25}
        listening={false}
      />
    );
    // Drag these to resize widthMm live; the opposite end stays put.
    const startHandle =
      selected && (
        <Line
          points={[span.start.x, span.start.y - 1, span.start.x, span.start.y + 1]}
          stroke={pal.select}
          strokeWidth={140}
          lineCap="round"
          hitStrokeWidth={260}
          draggable
          onClick={(e) => {
            e.cancelBubble = true;
          }}
          onTap={(e) => {
            e.cancelBubble = true;
          }}
          onDragStart={() => startElDrag(el, "start")}
          onDragMove={(e) => onElDragMove(e.target)}
          onDragEnd={(e) => onElDragEnd(e.target)}
        />
      );
    const endHandle =
      selected && (
        <Line
          points={[span.end.x, span.end.y - 1, span.end.x, span.end.y + 1]}
          stroke={pal.select}
          strokeWidth={140}
          lineCap="round"
          hitStrokeWidth={260}
          draggable
          onClick={(e) => {
            e.cancelBubble = true;
          }}
          onTap={(e) => {
            e.cancelBubble = true;
          }}
          onDragStart={() => startElDrag(el, "end")}
          onDragMove={(e) => onElDragMove(e.target)}
          onDragEnd={(e) => onElDragEnd(e.target)}
        />
      );
    if (el.type === "radiator") {
      const poly = radiatorPolygon(displayPlan, el);
      if (!poly) return null;
      return (
        <Group key={el.id}>
          {highlight}
          <Line points={flat(poly)} closed fill={pal.radiator} opacity={0.7} stroke={pal.wall} strokeWidth={15} />
          {hit}
          {startHandle}
          {endHandle}
        </Group>
      );
    }
    if (el.type === "window") {
      return (
        <Group key={el.id}>
          {highlight}
          <Line
            points={[span.start.x, span.start.y, span.end.x, span.end.y]}
            stroke={windowStroke}
            strokeWidth={90}
            lineCap="butt"
          />
          <Text
            text="window"
            x={(span.start.x + span.end.x) / 2 + span.normal.x * 180}
            y={(span.start.y + span.end.y) / 2 + span.normal.y * 180}
            fontSize={95}
            fill={pal.label}
            align="center"
            listening={false}
          />
          {hit}
          {startHandle}
          {endHandle}
        </Group>
      );
    }
    // door
    const swing = doorSwingPolygon(displayPlan, el);
    const hinge = el.hingeSide === "left" ? span.start : span.end;
    const trackOffset = { x: span.normal.x * 80, y: span.normal.y * 80 };
    return (
      <Group key={el.id}>
        {highlight}
        {/* gap in the wall */}
        <Line
          points={[span.start.x, span.start.y, span.end.x, span.end.y]}
          stroke={floorFill}
          strokeWidth={110}
          lineCap="butt"
        />
        {swing && (
          <Line
            points={flat(swing)}
            closed
            fill={pal.swing}
            stroke={pal.swingStroke}
            strokeWidth={18}
            dash={[50, 35]}
            opacity={0.9}
          />
        )}
        {el.doorType === "sliding" ? (
          /* sliding leaf runs on a track parallel to the wall */
          <Line
            points={[
              span.start.x + trackOffset.x,
              span.start.y + trackOffset.y,
              span.end.x + trackOffset.x,
              span.end.y + trackOffset.y,
            ]}
            stroke={doorStroke}
            strokeWidth={40}
            lineCap="round"
          />
        ) : el.doorType === "opening" ? null : (
          <Line
            points={[hinge.x, hinge.y, span.end.x, span.end.y]}
            stroke={doorStroke}
            strokeWidth={40}
            lineCap="round"
          />
        )}
        <Text
          text={el.isPrimaryEntry ? "entry" : el.doorType === "sliding" ? "sliding door" : "door"}
          x={(span.start.x + span.end.x) / 2 + span.normal.x * 220}
          y={(span.start.y + span.end.y) / 2 + span.normal.y * 220}
          fontSize={95}
          fill={el.isPrimaryEntry ? pal.select : pal.label}
          fontStyle={el.isPrimaryEntry ? "bold" : "normal"}
          align="center"
          listening={false}
        />
        {hit}
        {startHandle}
        {endHandle}
      </Group>
    );
  };

  return (
    <div ref={containerRef} style={{ width: "100%", height: "100%" }}>
      <Stage
        ref={(node) => {
          stageRef.current = node;
        }}
        width={size.w}
        height={size.h}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        style={{ touchAction: "none" }}
      >
        <Layer
          ref={(node) => {
            layerRef.current = node;
          }}
        >
          <Group scaleX={view.scale} scaleY={view.scale} x={view.x} y={view.y}>
            <Line points={roomPoints} closed fill={floorFill} stroke="transparent" />
            {showGrid && (
              <Group listening={false}>
                {Array.from({ length: Math.floor((bounds.maxX - bounds.minX) / 500) + 1 }, (_, i) => bounds.minX + i * 500).map(
                  (x) => (
                    <Line key={`gv${x}`} points={[x, bounds.minY, x, bounds.maxY]} stroke={pal.grid} strokeWidth={10} />
                  ),
                )}
                {Array.from({ length: Math.floor((bounds.maxY - bounds.minY) / 500) + 1 }, (_, i) => bounds.minY + i * 500).map(
                  (y) => (
                    <Line key={`gh${y}`} points={[bounds.minX, y, bounds.maxX, y]} stroke={pal.grid} strokeWidth={10} />
                  ),
                )}
              </Group>
            )}
            {/* skirting board: thin strip inside each wall */}
            <Group listening={false}>
              {displayPlan.walls.map((w) => {
                const len = wallLengthMm(w);
                if (len < 1) return null;
                const u = { x: (w.endMm.x - w.startMm.x) / len, y: (w.endMm.y - w.startMm.y) / len };
                let n = { x: -u.y, y: u.x };
                const mid = { x: (w.startMm.x + w.endMm.x) / 2, y: (w.startMm.y + w.endMm.y) / 2 };
                if (!pointInRoom(displayPlan, { x: mid.x + n.x * 100, y: mid.y + n.y * 100 })) n = { x: -n.x, y: -n.y };
                const d = displayPlan.design?.skirtingMm ?? DEFAULT_SKIRTING_MM;
                if (d < 1) return null; // no strip when skirting is off
                return (
                  <Line
                    key={`skirting-${w.wallId}`}
                    points={flat([
                      w.startMm,
                      w.endMm,
                      { x: w.endMm.x + n.x * d, y: w.endMm.y + n.y * d },
                      { x: w.startMm.x + n.x * d, y: w.startMm.y + n.y * d },
                    ])}
                    closed
                    fill={pal.base}
                  />
                );
              })}
            </Group>
            {/* floor area reference mark inside the top-left corner; below furniture so
                drags still hit items first. Canvas text has no font-variant-numeric,
                so tabular digits are not expressible here; the fixed-decimal area
                string barely changes width anyway. */}
            {(() => {
              const areaMm2 = roomAreaMm2(displayPlan);
              if (displayPlan.walls.length === 0 || areaMm2 <= 0) return null;
              // top-left interior corner, not the centroid: the centroid sits
              // under the empty-room hint and under center-placed furniture
              const vs = roomVertices(displayPlan);
              const minX = Math.min(...vs.map((v) => v.x));
              const minY = Math.min(...vs.map((v) => v.y));
              return (
                <Text
                  x={minX + 400}
                  y={minY + 400}
                  text={formatArea(plan.unitsDisplay, areaMm2)}
                  fontSize={64}
                  fill={pal.label}
                  opacity={0.65}
                  align="center"
                  listening={false}
                />
              );
            })()}
            {displayPlan.walls.map((w) => (
              <Line
                key={w.wallId}
                points={[w.startMm.x, w.startMm.y, w.endMm.x, w.endMm.y]}
                stroke={hoverWallId === w.wallId ? pal.select : wallStroke}
                strokeWidth={100}
                hitStrokeWidth={180}
                lineCap="butt"
                draggable
                onMouseEnter={() => {
                  setHoverWallId(w.wallId);
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "grab";
                }}
                onMouseLeave={() => {
                  setHoverWallId((h) => (h === w.wallId ? null : h));
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "";
                }}
                onDragStart={() => {
                  const p = stageRef.current?.getPointerPosition();
                  if (!p) return;
                  wallDragRef.current = { basePlan: plan, wallId: w.wallId, startMm: toMm(p), dx: 0, dy: 0 };
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "grabbing";
                }}
                onDragMove={(e) => {
                  const drag = wallDragRef.current;
                  const p = stageRef.current?.getPointerPosition();
                  if (!drag || !p) return;
                  const cur = toMm(p);
                  drag.dx = cur.x - drag.startMm.x;
                  drag.dy = cur.y - drag.startMm.y;
                  e.target.position({ x: 0, y: 0 });
                  setLiveWalls(moveWall(drag.basePlan, drag.wallId, Math.round(drag.dx), Math.round(drag.dy)));
                }}
                onDragEnd={(e) => {
                  const drag = wallDragRef.current;
                  wallDragRef.current = null;
                  e.target.position({ x: 0, y: 0 });
                  setLiveWalls(null);
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "";
                  if (!drag) return;
                  const sdx = snap(drag.dx);
                  const sdy = snap(drag.dy);
                  if (sdx !== 0 || sdy !== 0) onWallsChange(moveWall(drag.basePlan, drag.wallId, sdx, sdy));
                }}
                onDblClick={() => addVertexOnWall(w.wallId)}
                onDoubleTap={() => addVertexOnWall(w.wallId)}
              />
            ))}
            {displayPlan.walls.map((w) => {
              const mid = { x: (w.startMm.x + w.endMm.x) / 2, y: (w.startMm.y + w.endMm.y) / 2 };
              const len = wallLengthMm(w);
              const dir = { x: mid.x - centroid.x, y: mid.y - centroid.y };
              const dl = Math.hypot(dir.x, dir.y) || 1;
              const text = formatDimension(len, plan.unitsDisplay);
              // generous invisible hit area: glyph-only hit-testing makes the
              // label nearly impossible to click between characters
              const hitW = text.length * 90 * 0.55 + 40;
              const hitH = 90 * 1.7;
              return (
                <Group
                  key={`${w.wallId}-label`}
                  x={mid.x + (dir.x / dl) * 320}
                  y={mid.y + (dir.y / dl) * 320}
                  onClick={(e) => {
                    e.cancelBubble = true;
                    startLengthEdit(w.wallId);
                  }}
                  onTap={(e) => {
                    e.cancelBubble = true;
                    startLengthEdit(w.wallId);
                  }}
                >
                  <Rect x={-hitW / 2} y={-hitH / 2} width={hitW} height={hitH} fill="rgba(0,0,0,0)" />
                  <Text
                    text={text}
                    fontSize={90}
                    fill={editingWallId === w.wallId ? pal.select : pal.label}
                    align="center"
                    verticalAlign="middle"
                    listening={false}
                  />
                </Group>
              );
            })}
            {displayPlan.architecturalElements.map(renderElement)}
            {/* vertices render above elements so a vertex sitting on a door or
                window span stays clickable */}
            {vertices.map((v, i) => (
              <Circle
                key={`vertex-${i}`}
                x={v.x}
                y={v.y}
                radius={55}
                scaleX={hoverVertexIdx === i ? 1.25 : 1}
                scaleY={hoverVertexIdx === i ? 1.25 : 1}
                fill={selectedVertex && Math.abs(selectedVertex.x - v.x) <= 0.5 && Math.abs(selectedVertex.y - v.y) <= 0.5 ? pal.select : pal.roomFill}
                stroke={pal.select}
                strokeWidth={25}
                opacity={0.95}
                draggable
                onMouseEnter={() => {
                  setHoverVertexIdx(i);
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "grab";
                }}
                onMouseLeave={() => {
                  setHoverVertexIdx((h) => (h === i ? null : h));
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "";
                }}
                onClick={(e) => {
                  e.cancelBubble = true;
                  setSelectedVertex(v);
                }}
                onTap={(e) => {
                  e.cancelBubble = true;
                  setSelectedVertex(v);
                }}
                onDragStart={() => {
                  vertexDragRef.current = { basePlan: plan, from: v };
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "grabbing";
                }}
                onDragMove={(e) => {
                  const drag = vertexDragRef.current;
                  if (!drag) return;
                  const node = e.target;
                  const raw = { x: Math.round(node.x()), y: Math.round(node.y()) };
                  const target = snapEnabled ? snapVertexOrtho(drag.basePlan, drag.from, raw) : raw;
                  setLiveWalls(moveVertex(drag.basePlan, drag.from, target));
                }}
                onDragEnd={(e) => {
                  const drag = vertexDragRef.current;
                  vertexDragRef.current = null;
                  const node = e.target;
                  const c = stageRef.current?.container();
                  if (c) c.style.cursor = "";
                  setSelectedVertex(null);
                  setLiveWalls(null);
                  const base = drag?.basePlan ?? plan;
                  const from = drag?.from ?? v;
                  const raw = { x: snap(node.x()), y: snap(node.y()) };
                  const target = snapEnabled ? snapVertexOrtho(base, from, raw) : raw;
                  // plain drag moves the vertex; the bay cut is opt-in via the rail toggle
                  onWallsChange(
                    extendOnDrag
                      ? extendVertexBay(base, from, target) ?? moveVertex(base, from, target)
                      : moveVertex(base, from, target),
                  );
                }}
              />
            ))}
            {shownItems(floorItems).map(renderFurniture)}
            {shownItems(obstacleItems).map(renderFurniture)}
            {snapGuides.map((g, idx) => (
              <Line
                key={`snap-guide-${idx}`}
                points={[g.x1, g.y1, g.x2, g.y2]}
                stroke={g.kind === "wall" ? pal.gapWall : pal.gapItem}
                strokeWidth={18}
                dash={[50, 35]}
                opacity={0.85}
                listening={false}
              />
            ))}
            {/* gap measures for the selected item: dashed line + little box */}
            {[
              wallGap && { g: wallGap, color: pal.gapWall, key: "gap-wall" },
              obstacleGap && { g: obstacleGap, color: pal.gapItem, key: "gap-item" },
            ].map(
              (entry) =>
                entry &&
                (() => {
                  const { g, color, key } = entry;
                  const text = formatDimension(Math.round(g.distanceMm), plan.unitsDisplay);
                  const fs = 95;
                  const pw = text.length * fs * 0.62 + 56;
                  const ph = fs * 1.5;
                  const mx = (g.from.x + g.to.x) / 2;
                  const my = (g.from.y + g.to.y) / 2;
                  return (
                    <Group key={key} listening={false}>
                      <Line
                        points={[g.from.x, g.from.y, g.to.x, g.to.y]}
                        stroke={color}
                        strokeWidth={16}
                        dash={[45, 30]}
                        opacity={0.9}
                      />
                      <Group x={mx} y={my}>
                        <Rect
                          x={-pw / 2}
                          y={-ph / 2}
                          width={pw}
                          height={ph}
                          cornerRadius={ph / 2}
                          fill={pal.pill}
                          stroke={color}
                          // 1.5 screen px at any zoom
                          strokeWidth={1.5 / view.scale}
                        />
                        <Text
                          text={text}
                          x={-pw / 2}
                          y={-ph / 2}
                          width={pw}
                          height={ph}
                          align="center"
                          verticalAlign="middle"
                          fontSize={fs}
                          fill={pal.ink}
                        />
                      </Group>
                    </Group>
                  );
                })(),
            )}
          </Group>
        </Layer>
      </Stage>
      <div className="canvas-hint">
        Drag walls, corners, or items · Drag doors/windows along their wall · Click wall lengths to edit · Double-click wall to split
      </div>
      {editingWall && editLabelPos && (
        <input
          aria-label="Wall length"
          autoFocus
          type="number"
          min={0}
          step={plan.unitsDisplay === "m" ? 0.1 : 1}
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitWallLength();
            if (e.key === "Escape") setEditingWallId(null);
          }}
          onBlur={commitWallLength}
          style={{
            position: "absolute",
            left: Math.max(0, editLabelPos.x - 48),
            top: Math.max(0, editLabelPos.y - 14),
            width: 96,
            fontSize: 13,
          }}
        />
      )}
      <div className="scale-bar" aria-label="Scale indicator">
        <span className="scale-bar-line" style={{ width: Math.round(scaleBarMm * view.scale) }} />
        <span>{formatDimension(scaleBarMm, plan.unitsDisplay)}</span>
      </div>
      <div style={{ position: "absolute", right: 8, bottom: 8, display: "flex", gap: 4 }}>
        {selectedVertexLive && (
          <button
            aria-label="Remove vertex"
            onClick={() => {
              const walls = removeVertexAt(plan, selectedVertex!);
              setSelectedVertex(null);
              if (walls) onWallsChange(walls);
            }}
          >
            Remove vertex
          </button>
        )}
        <button aria-label="Zoom in" onClick={() => setView((v) => ({ ...v, scale: Math.min(2, v.scale * 1.2) }))}>+</button>
        <button aria-label="Zoom out" onClick={() => setView((v) => ({ ...v, scale: Math.max(0.02, v.scale / 1.2) }))}>−</button>
        <button onClick={fit}>Fit</button>
      </div>
      {selectedElement && (
        <div className="selection-bar" role="toolbar" aria-label={`${selectedElement.type} controls`}>
          <span
            style={{
              maxWidth: 120,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontWeight: 600,
            }}
          >
            {selectedElement.type === "door"
              ? "Door"
              : selectedElement.type === "window"
                ? "Window"
                : selectedElement.type === "radiator"
                  ? "Radiator"
                  : "Pillar"}
          </span>
          {selectedElement.type !== "pillar" && (
            <>
              <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span className="small">Wall</span>
                <select
                  aria-label="Wall"
                  value={selectedElement.wallId ?? plan.walls[0]!.wallId}
                  onChange={(e) => {
                    const wall = plan.walls.find((w) => w.wallId === e.target.value);
                    onElementChange(selectedElement.id, {
                      wallId: e.target.value,
                      offsetMm: wall
                        ? clampWallOffset(selectedElement.offsetMm ?? 0, selectedElement.widthMm, wallLengthMm(wall))
                        : selectedElement.offsetMm,
                    });
                  }}
                >
                  {plan.walls.map((w, i) => (
                    <option key={w.wallId} value={w.wallId}>
                      Wall {i + 1}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span className="small">Offset</span>
                <input
                  type="number"
                  inputMode="numeric"
                  aria-label="Offset along wall in centimetres"
                  min={0}
                  max={Math.max(
                    0,
                    Math.round(
                      (wallLengthMm(plan.walls.find((w) => w.wallId === selectedElement.wallId) ?? plan.walls[0]!) -
                        selectedElement.widthMm) /
                        10,
                    ),
                  )}
                  value={Math.round((selectedElement.offsetMm ?? 0) / 10)}
                  onChange={(e) => {
                    const cm = Number(e.target.value);
                    if (!Number.isFinite(cm)) return;
                    const wall = plan.walls.find((w) => w.wallId === selectedElement.wallId) ?? plan.walls[0]!;
                    onElementChange(selectedElement.id, {
                      offsetMm: Math.round(clampWallOffset(cm * 10, selectedElement.widthMm, wallLengthMm(wall))),
                    });
                  }}
                  style={{ width: 56 }}
                />
              </label>
            </>
          )}
          <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span className="small">W</span>
            <input
              type="number"
              inputMode="numeric"
              aria-label="Width in centimetres"
              min={10}
              max={2500}
              value={Math.round(selectedElement.widthMm / 10)}
              onChange={(e) => {
                const cm = Number(e.target.value);
                if (!Number.isFinite(cm)) return;
                const wall = plan.walls.find((w) => w.wallId === selectedElement.wallId);
                const maxCm =
                  selectedElement.type === "pillar" ? 2500 : Math.min(2500, Math.round(wallLengthMm(wall ?? plan.walls[0]!) / 10));
                onElementChange(selectedElement.id, {
                  widthMm: Math.min(maxCm, Math.max(10, Math.round(cm))) * 10,
                });
              }}
              style={{ width: 56 }}
            />
          </label>
          {selectedElement.type === "door" && (
            <>
              <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <span className="small">Type</span>
                <select
                  aria-label="Door type"
                  value={selectedElement.doorType ?? "hinged"}
                  onChange={(e) => {
                    const doorType = e.target.value as NonNullable<ArchitecturalElement["doorType"]>;
                    onElementChange(selectedElement.id, {
                      doorType,
                      // Schema requires swing + hinge on hinged doors.
                      ...(doorType === "hinged"
                        ? {
                            swingDirection: selectedElement.swingDirection ?? "inward",
                            hingeSide: selectedElement.hingeSide ?? "left",
                          }
                        : {}),
                    });
                  }}
                >
                  <option value="hinged">Hinged</option>
                  <option value="sliding">Sliding</option>
                  <option value="opening">Opening</option>
                </select>
              </label>
              {selectedElement.doorType !== "opening" && (
                <>
                  <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span className="small">Swing</span>
                    <select
                      aria-label="Door swing"
                      value={selectedElement.swingDirection ?? "inward"}
                      onChange={(e) =>
                        onElementChange(selectedElement.id, { swingDirection: e.target.value as "inward" | "outward" })
                      }
                    >
                      <option value="inward">Inward</option>
                      <option value="outward">Outward</option>
                    </select>
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
                    <span className="small">Hinge</span>
                    <select
                      aria-label="Door hinge side"
                      value={selectedElement.hingeSide ?? "left"}
                      onChange={(e) =>
                        onElementChange(selectedElement.id, { hingeSide: e.target.value as "left" | "right" })
                      }
                    >
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </label>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}