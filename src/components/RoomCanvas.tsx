import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Circle, Stage, Layer, Group, Rect, Line, Text } from "react-konva";
import type Konva from "konva";
import type { PlacedFurniture, RoomPlan, RoomWall } from "@/types/room";
import {
  doorSwingPolygon,
  pillarPolygon,
  radiatorPolygon,
  roomCentroid,
  wallSpan,
  type Pt,
} from "@/engine/geometry";
import { addVertexAt, moveVertex, removeVertexAt, roomVertices, setWallLength } from "@/engine/wallEdit";
import { displayToMm, formatDimension } from "@/engine/units";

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
  dark: boolean;
  onSelect: (id: string | null) => void;
  onMoveCommit: (id: string, x: number, y: number) => void;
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
  dark,
  onSelect,
  onMoveCommit,
  onWallsChange,
  onStageReady,
}: RoomCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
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
  const panRef = useRef<{ startX: number; startY: number; viewX: number; viewY: number; moved: boolean } | null>(null);
  const pal = dark ? PALETTES.dark : PALETTES.light;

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
    return () => ro.disconnect();
  }, []);

  // Refit when the room geometry changes shape (preset switch), not on every edit.
  const geomKey = plan.walls.map((w) => `${w.wallId}:${w.startMm.x},${w.startMm.y},${w.endMm.x},${w.endMm.y}`).join("|");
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
  const centroid = roomCentroid(plan);

  const toMm = (p: { x: number; y: number }): Pt => ({
    x: (p.x - view.x) / view.scale,
    y: (p.y - view.y) / view.scale,
  });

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
    const len = Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y);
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

  const vertices = roomVertices(plan);
  const selectedVertexLive = selectedVertex && vertices.some((v) => Math.abs(v.x - selectedVertex.x) <= 0.5 && Math.abs(v.y - selectedVertex.y) <= 0.5);

  const editingWall = editingWallId ? plan.walls.find((w) => w.wallId === editingWallId) : undefined;
  const editLabelPos = useMemo(() => {
    if (!editingWall) return null;
    const mid = { x: (editingWall.startMm.x + editingWall.endMm.x) / 2, y: (editingWall.startMm.y + editingWall.endMm.y) / 2 };
    const dir = { x: mid.x - centroid.x, y: mid.y - centroid.y };
    const dl = Math.hypot(dir.x, dir.y) || 1;
    const mm = { x: mid.x + (dir.x / dl) * 220, y: mid.y + (dir.y / dl) * 220 };
    return { x: mm.x * view.scale + view.x, y: mm.y * view.scale + view.y };
  }, [editingWall, centroid.x, centroid.y, view.scale, view.x, view.y]);

  const roomPoints = plan.walls.flatMap((w) => [w.startMm.x, w.startMm.y]);
  const floorItems = plan.furniture.filter((f) => f.layer === "floor");
  const obstacleItems = plan.furniture.filter((f) => f.layer === "obstacle");

  // Label pills: truncate to one line, and drop a label when it would sit on
  // top of an already-placed label. The selected item wins ties; otherwise the
  // earlier item in plan order keeps its label.
  // ponytail: axis-aligned boxes, rotation ignored — exact AABBs need SAT for
  // arbitrary angles; 0/90 deg (the common case) is unaffected.
  const labels = useMemo(() => {
    type Box = { x: number; y: number; hw: number; hh: number };
    const candidates = plan.furniture.map((item) => {
      const fs = Math.min(120, Math.min(item.widthMm, item.depthMm) / 3.2);
      const text = item.label.length > 26 ? `${item.label.slice(0, 24).trimEnd()}…` : item.label;
      const pw = text.length * fs * 0.52 + 36;
      const fh = fs * 1.5;
      return { item, text, fs, pw, fh, selected: item.instanceId === selectedId };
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

  const renderFurniture = (item: PlacedFurniture) => {
    const selected = item.instanceId === selectedId;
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
        draggable
        onClick={(e) => {
          e.cancelBubble = true;
          onSelect(item.instanceId);
        }}
        onTap={(e) => {
          e.cancelBubble = true;
          onSelect(item.instanceId);
        }}
        onDragEnd={(e) => {
          const node = e.target;
          onMoveCommit(item.instanceId, snap(node.x()), snap(node.y()));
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
          stroke={collided ? pal.collision : selected ? pal.select : pal.wall}
          strokeWidth={collided || selected ? 45 : isRug ? 25 : 20}
          dash={isRug ? [80, 50] : undefined}
          cornerRadius={20}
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
      </Group>
    );
  };

  const renderElement = (el: RoomPlan["architecturalElements"][number]) => {
    if (el.type === "pillar") {
      const poly = pillarPolygon(el);
      if (!poly) return null;
      return <Line key={el.id} points={flat(poly)} closed fill={pal.pillar} stroke={pal.wall} strokeWidth={20} />;
    }
    const span = wallSpan(plan, el);
    if (!span) return null;
    if (el.type === "radiator") {
      const poly = radiatorPolygon(plan, el);
      if (!poly) return null;
      return (
        <Line key={el.id} points={flat(poly)} closed fill={pal.radiator} opacity={0.7} stroke={pal.wall} strokeWidth={15} />
      );
    }
    if (el.type === "window") {
      return (
        <Group key={el.id}>
          <Line
            points={[span.start.x, span.start.y, span.end.x, span.end.y]}
            stroke={pal.window}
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
        </Group>
      );
    }
    // door
    const swing = doorSwingPolygon(plan, el);
    const hinge = el.hingeSide === "left" ? span.start : span.end;
    const trackOffset = { x: span.normal.x * 80, y: span.normal.y * 80 };
    return (
      <Group key={el.id}>
        {/* gap in the wall */}
        <Line
          points={[span.start.x, span.start.y, span.end.x, span.end.y]}
          stroke={pal.roomFill}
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
            stroke={pal.wall}
            strokeWidth={40}
            lineCap="round"
          />
        ) : el.doorType === "opening" ? null : (
          <Line
            points={[hinge.x, hinge.y, span.end.x, span.end.y]}
            stroke={pal.wall}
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
        <Layer>
          <Group scaleX={view.scale} scaleY={view.scale} x={view.x} y={view.y}>
            <Line points={roomPoints} closed fill={pal.roomFill} stroke="transparent" />
            {plan.walls.map((w) => (
              <Line
                key={w.wallId}
                points={[w.startMm.x, w.startMm.y, w.endMm.x, w.endMm.y]}
                stroke={pal.wall}
                strokeWidth={100}
                lineCap="butt"
                onDblClick={() => addVertexOnWall(w.wallId)}
                onDoubleTap={() => addVertexOnWall(w.wallId)}
              />
            ))}
            {plan.walls.map((w) => {
              const mid = { x: (w.startMm.x + w.endMm.x) / 2, y: (w.startMm.y + w.endMm.y) / 2 };
              const len = Math.round(Math.hypot(w.endMm.x - w.startMm.x, w.endMm.y - w.startMm.y));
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
                  x={mid.x + (dir.x / dl) * 220}
                  y={mid.y + (dir.y / dl) * 220}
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
            {vertices.map((v, i) => (
              <Circle
                key={`vertex-${i}`}
                x={v.x}
                y={v.y}
                radius={55}
                fill={selectedVertex && Math.abs(selectedVertex.x - v.x) <= 0.5 && Math.abs(selectedVertex.y - v.y) <= 0.5 ? pal.select : pal.roomFill}
                stroke={pal.select}
                strokeWidth={25}
                opacity={0.9}
                draggable
                onClick={(e) => {
                  e.cancelBubble = true;
                  setSelectedVertex(v);
                }}
                onTap={(e) => {
                  e.cancelBubble = true;
                  setSelectedVertex(v);
                }}
                onDragEnd={(e) => {
                  const node = e.target;
                  setSelectedVertex(null);
                  onWallsChange(moveVertex(plan, v, { x: snap(node.x()), y: snap(node.y()) }));
                }}
              />
            ))}
            {plan.architecturalElements.map(renderElement)}
            {floorItems.map(renderFurniture)}
            {obstacleItems.map(renderFurniture)}
          </Group>
        </Layer>
      </Stage>
      <div className="canvas-hint">
        Drag items to move, R to rotate, Delete to remove, scroll to zoom, drag empty space to pan. Click a wall
        label to edit its length, double-click a wall to add a vertex, drag a vertex handle to reshape, click a
        vertex then “Remove vertex” to merge walls.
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
    </div>
  );
}