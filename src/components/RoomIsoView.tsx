import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Group, Layer, Line, Stage, Text } from "react-konva";
import type { FurnitureCategory, PlacedFurniture, RoomPlan } from "@/types/room";
import { furnitureCorners, wallSpan, type Pt } from "@/engine/geometry";
import { formatDimension } from "@/engine/units";

const DEFAULT_HEIGHT_MM: Record<FurnitureCategory, number> = {
  bed: 550,
  wardrobe: 2010,
  desk: 750,
  sofa: 850,
  table: 750,
  chair: 820,
  mirror: 1700,
  storage: 1350,
  nightstand: 550,
  rug: 15,
  other: 800,
};

const CAT_COLORS: Record<FurnitureCategory, [string, string, string]> = {
  // [top, left, right]
  bed: ["#dce8f2", "#c1d4e3", "#a8bfd3"],
  wardrobe: ["#e8dfd0", "#d4c6b0", "#bfb098"],
  desk: ["#e5d8c8", "#d0bea8", "#baa68f"],
  sofa: ["#dce6dc", "#c0d1c0", "#a6bca6"],
  table: ["#eadcc9", "#d5c2a8", "#bfa98c"],
  chair: ["#ebe2d6", "#d6c9b8", "#c2b39f"],
  mirror: ["#dbeaf0", "#bdd6e0", "#9fc0ce"],
  storage: ["#e6ded0", "#d1c5b1", "#bcb09a"],
  nightstand: ["#e9dfd2", "#d4c6b5", "#bfb09e"],
  rug: ["#ece7dc", "#dbd4c5", "#cac2b1"],
  other: ["#e4e4e4", "#cccccc", "#b5b5b5"],
};

export function itemHeightMm(item: PlacedFurniture): number {
  return item.heightMm ?? DEFAULT_HEIGHT_MM[item.category] ?? 800;
}

interface RoomIsoViewProps {
  plan: RoomPlan;
  selectedId: string | null;
  dark: boolean;
  onSelect: (id: string | null) => void;
}

export function RoomIsoView({ plan, selectedId, dark, onSelect }: RoomIsoViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [angleIdx, setAngleIdx] = useState(0); // 0, 1, 2, 3 -> 0/90/180/270 deg orbit
  const [ceilingMm, setCeilingMm] = useState(2400);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const center = useMemo(() => {
    const pts = plan.walls.flatMap((w) => [w.startMm, w.endMm]);
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, span: Math.max(maxX - minX, maxY - minY, 2000) };
  }, [plan.walls]);

  // Rotate around room center by 90*angleIdx, then project isometric
  const project = useMemo(() => {
    const rad = (angleIdx * Math.PI) / 2;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const scale = Math.min(size.w / (center.span * 1.9), size.h / (center.span * 1.3 + ceilingMm * 1.3));
    const ox = size.w / 2;
    const oy = size.h * 0.56 + (ceilingMm * scale) * 0.25;
    return (xMm: number, yMm: number, zMm: number): Pt => {
      const dx = xMm - center.x;
      const dy = yMm - center.y;
      const rx = dx * c - dy * s;
      const ry = dx * s + dy * c;
      return {
        x: ox + (rx - ry) * 0.866 * scale,
        y: oy + ((rx + ry) * 0.5 - zMm) * scale,
      };
    };
  }, [angleIdx, center, ceilingMm, size.w, size.h]);

  // Depth key for painter's algorithm (larger rx+ry is closer to viewer)
  const depthOf = (xMm: number, yMm: number): number => {
    const rad = (angleIdx * Math.PI) / 2;
    const dx = xMm - center.x;
    const dy = yMm - center.y;
    const rx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ry = dx * Math.sin(rad) + dy * Math.cos(rad);
    return rx + ry;
  };

  const flat = (pts: Pt[]) => pts.flatMap((p) => [p.x, p.y]);
  const floorPts = plan.walls.map((w) => project(w.startMm.x, w.startMm.y, 0));

  // Split walls into back walls (opaque) and front walls (cutaway translucent so user sees inside)
  const wallsWithDepth = plan.walls.map((w) => ({
    w,
    d: depthOf((w.startMm.x + w.endMm.x) / 2, (w.startMm.y + w.endMm.y) / 2),
  }));
  const backWalls = wallsWithDepth.filter((x) => x.d <= 0).sort((a, b) => a.d - b.d);
  const frontWalls = wallsWithDepth.filter((x) => x.d > 0).sort((a, b) => a.d - b.d);

  const sortedFurniture = [...plan.furniture].sort((a, b) => {
    if (a.layer !== b.layer) return a.layer === "floor" ? -1 : 1;
    return depthOf(a.xMm, a.yMm) - depthOf(b.xMm, b.yMm);
  });

  const wallFill = dark ? "#38352e" : "#ebe6dc";
  const wallStroke = dark ? "#8c867a" : "#6d675c";
  const floorFill = dark ? "#2a2823" : "#ffffff";
  const ink = dark ? "#ece9e1" : "#23211c";
  const accent = dark ? "#3fa492" : "#0f6b5c";

  const renderWall = (w: RoomPlan["walls"][number], cutaway: boolean) => {
    const h = cutaway ? 320 : ceilingMm;
    const quad = [
      project(w.startMm.x, w.startMm.y, 0),
      project(w.endMm.x, w.endMm.y, 0),
      project(w.endMm.x, w.endMm.y, h),
      project(w.startMm.x, w.startMm.y, h),
    ];
    const openings = plan.architecturalElements.filter((e) => e.wallId === w.wallId && !cutaway);
    return (
      <Group key={w.wallId} listening={false}>
        <Line
          points={flat(quad)}
          closed
          fill={wallFill}
          opacity={cutaway ? 0.35 : 0.95}
          stroke={wallStroke}
          strokeWidth={1.2}
        />
        {openings.map((el) => {
          const span = wallSpan(plan, el);
          if (!span) return null;
          const z0 = el.type === "window" ? 900 : el.type === "radiator" ? 120 : 0;
          const z1 = el.type === "window" ? Math.min(ceilingMm - 200, 2100) : el.type === "radiator" ? 720 : Math.min(ceilingMm - 100, 2100);
          const oq = [
            project(span.start.x, span.start.y, z0),
            project(span.end.x, span.end.y, z0),
            project(span.end.x, span.end.y, z1),
            project(span.start.x, span.start.y, z1),
          ];
          const fill = el.type === "window" ? "#9ec5e3" : el.type === "radiator" ? "#c98a7d" : dark ? "#4a463d" : "#d8d1c3";
          return <Line key={el.id} points={flat(oq)} closed fill={fill} opacity={0.85} stroke={wallStroke} strokeWidth={1} />;
        })}
      </Group>
    );
  };

  const renderBox = (item: PlacedFurniture) => {
    const h = itemHeightMm(item);
    const corners = furnitureCorners(item);
    const bot = corners.map((p) => project(p.x, p.y, 0));
    const top = corners.map((p) => project(p.x, p.y, h));
    const [topCol, leftCol, rightCol] = CAT_COLORS[item.category] ?? CAT_COLORS.other;
    const selected = item.instanceId === selectedId;
    const stroke = selected ? accent : wallStroke;
    const sw = selected ? 2 : 0.9;

    // Draw the two front-facing side quads (edges whose midpoint has higher depth than center)
    const itemD = depthOf(item.xMm, item.yMm);
    const faces = [0, 1, 2, 3].map((i) => {
      const j = (i + 1) % 4;
      const a = corners[i]!;
      const b = corners[j]!;
      return { i, j, d: depthOf((a.x + b.x) / 2, (a.y + b.y) / 2) };
    });
    const visibleSides = faces.filter((f) => f.d >= itemD - 1);
    const topCenter = project(item.xMm, item.yMm, h);

    return (
      <Group
        key={item.instanceId}
        onClick={(e) => {
          e.cancelBubble = true;
          onSelect(item.instanceId);
        }}
        onTap={(e) => {
          e.cancelBubble = true;
          onSelect(item.instanceId);
        }}
      >
        {visibleSides.map((f, idx) => (
          <Line
            key={f.i}
            points={flat([bot[f.i]!, bot[f.j]!, top[f.j]!, top[f.i]!])}
            closed
            fill={idx === 0 ? leftCol : rightCol}
            stroke={stroke}
            strokeWidth={sw}
          />
        ))}
        <Line points={flat(top)} closed fill={topCol} stroke={stroke} strokeWidth={sw} />
        {(selected || h >= 1200) && (
          <Text
            text={`${item.label.slice(0, 16)} (${formatDimension(h, plan.unitsDisplay)} tall)`}
            x={topCenter.x - 70}
            y={topCenter.y - 16}
            width={140}
            align="center"
            fontSize={11}
            fill={ink}
            listening={false}
          />
        )}
      </Group>
    );
  };

  return (
    <div ref={containerRef} style={{ width: "100%", height: "100%", position: "relative" }}>
      <Stage width={size.w} height={size.h} onClick={() => onSelect(null)}>
        <Layer>
          <Line points={flat(floorPts)} closed fill={floorFill} stroke={wallStroke} strokeWidth={1.5} listening={false} />
          {backWalls.map(({ w }) => renderWall(w, false))}
          {sortedFurniture.map(renderBox)}
          {frontWalls.map(({ w }) => renderWall(w, true))}
        </Layer>
      </Stage>
      <div className="iso-controls" aria-label="3D view controls">
        <button onClick={() => setAngleIdx((a) => (a + 1) % 4)}>Rotate view 90°</button>
        <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
          Ceiling: {formatDimension(ceilingMm, plan.unitsDisplay)}
          <input
            type="range"
            min={2000}
            max={3600}
            step={100}
            value={ceilingMm}
            onChange={(e) => setCeilingMm(Number(e.target.value))}
            aria-label="Ceiling height"
          />
        </label>
      </div>
    </div>
  );
}
