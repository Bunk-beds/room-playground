import { Circle, Group, Line, Rect } from "react-konva";
import type { FurnitureCategory } from "@/types/room";

export interface FurnitureShapeProps {
  category: FurnitureCategory;
  widthMm: number;
  depthMm: number;
  stroke: string;
  frontColor: string;
}

/**
 * Crisp top-down architectural linework for a furniture item. Local coords are
 * centred on the item; the semantic front is +y (marked by the front tick).
 * Drawn above the parent fill, never interactive.
 */
export function FurnitureShape({ category, widthMm: w, depthMm: d, stroke, frontColor }: FurnitureShapeProps) {
  if (!(w > 0) || !(d > 0)) return <Group listening={false} />;
  const hw = w / 2;
  const hd = d / 2;
  // Stroke widths stay in 12–20 mm regardless of item size.
  const sw = Math.min(18, Math.max(12, Math.min(w, d) / 80));
  const swT = Math.min(20, Math.max(sw, sw * 1.25));
  const radius = Math.min(hw, hd) * 0.04;

  const L = (points: number[], width = sw, dash?: number[], key?: number, color = stroke) => (
    <Line key={key} points={points} stroke={color} strokeWidth={width} opacity={0.45} dash={dash} listening={false} />
  );
  const R = (
    x: number, y: number, rw: number, rh: number,
    width = sw, extra?: { cornerRadius?: number; dash?: number[] },
  ) => (
    <Rect
      x={x} y={y} width={rw} height={rh} stroke={stroke} strokeWidth={width} opacity={0.45} fill="transparent"
      cornerRadius={extra?.cornerRadius} dash={extra?.dash} listening={false}
    />
  );
  const C = (x: number, y: number) => (
    <Circle x={x} y={y} radius={sw * 0.8} fill={stroke} opacity={0.45} listening={false} />
  );
  // Vertical divider at x, spanning y1..y2.
  const V = (x: number, y1: number, y2: number, key: number) => (
    <Line key={key} points={[x, y1, x, y2]} stroke={stroke} strokeWidth={sw} opacity={0.45} listening={false} />
  );

  let detail: React.ReactNode;
  switch (category) {
    case "bed":
      detail = (
        <>
          {R(-hw * 0.92, -hd, hw * 1.84, hd * 0.12, swT)}
          {R(-hw * 0.82, -hd * 0.92, hw * 0.7, hd * 0.26, sw, { cornerRadius: radius })}
          {R(hw * 0.12, -hd * 0.92, hw * 0.7, hd * 0.26, sw, { cornerRadius: radius })}
          {L([-hw * 0.95, 0, hw * 0.95, 0])}
        </>
      );
      break;
    case "sofa": {
      const dividers = w > 1500 ? [-hw / 3, hw / 3] : [0];
      detail = (
        <>
          {R(-hw * 0.95, -hd, hw * 1.9, hd * 0.18, swT)}
          {R(-hw, -hd * 0.75, hw * 0.14, hd * 1.55, swT)}
          {R(hw * 0.86, -hd * 0.75, hw * 0.14, hd * 1.55, swT)}
          {L([-hw * 0.86, -hd * 0.6, hw * 0.86, -hd * 0.6])}
          {dividers.map((x, i) => V(x, -hd * 0.6, hd * 0.85, i))}
        </>
      );
      break;
    }
    case "wardrobe": {
      const n = w > 1800 ? 3 : w > 1000 ? 2 : 1;
      const doors = n === 3 ? [(-2 * hw) / 3, 0, (2 * hw) / 3] : n === 2 ? [-hw / 2, hw / 2] : [0];
      detail = (
        <>
          {L([-hw * 0.92, hd * 0.4, hw * 0.92, hd * 0.4])}
          {doors.slice(1).map((x, i) => V((doors[i]! + x) / 2, hd * 0.4, hd * 0.95, i))}
          {doors.map((x, i) => L([x - hw * 0.05, hd * 0.85, x + hw * 0.05, hd * 0.85], sw, undefined, i + 10))}
        </>
      );
      break;
    }
    case "desk":
      detail = (
        <>
          {R(-hw * 0.92, -hd * 0.92, hw * 1.84, hd * 1.84)}
          {R(-hw * 0.35, -hd * 0.85, hw * 0.7, hd * 0.28)}
          {R(-hw * 0.28, hd * 0.55, hw * 0.56, hd * 0.32)}
        </>
      );
      break;
    case "table":
      detail = (
        <>
          {R(-hw * 0.9, -hd * 0.9, hw * 1.8, hd * 1.8)}
          {C(-hw * 0.85, -hd * 0.85)}
          {C(hw * 0.85, -hd * 0.85)}
          {C(-hw * 0.85, hd * 0.85)}
          {C(hw * 0.85, hd * 0.85)}
        </>
      );
      break;
    case "chair":
      detail = (
        <>
          {R(-hw * 0.8, -hd, hw * 1.6, hd * 0.2, swT)}
          {L([-hw * 0.7, -hd * 0.32, hw * 0.7, -hd * 0.32])}
          {R(-hw * 0.65, -hd * 0.5, hw * 1.3, hd * 1.3)}
        </>
      );
      break;
    case "mirror":
      detail = (
        <>
          {R(-hw * 0.94, -hd * 0.94, hw * 1.88, hd * 1.88)}
          {L([-hw * 0.7, -hd * 0.7, hw * 0.2, hd * 0.7])}
          {L([-hw * 0.2, -hd * 0.7, hw * 0.7, hd * 0.7])}
        </>
      );
      break;
    case "nightstand":
      detail = (
        <>
          {R(-hw * 0.92, -hd * 0.92, hw * 1.84, hd * 1.84)}
          {L([-hw * 0.85, hd * 0.4, hw * 0.85, hd * 0.4])}
          {L([-hw * 0.2, hd * 0.8, hw * 0.2, hd * 0.8], swT)}
        </>
      );
      break;
    case "storage": {
      const centers = w >= 900 ? [-hw / 2, hw / 2] : [0];
      detail = (
        <>
          {L([-hw * 0.92, -hd * 0.33, hw * 0.92, -hd * 0.33])}
          {L([-hw * 0.92, hd * 0.33, hw * 0.92, hd * 0.33])}
          {w >= 900 && L([0, -hd * 0.9, 0, hd * 0.9])}
          {centers.map((x, i) => L([x, hd * 0.8, x, hd * 0.92], sw, undefined, i))}
        </>
      );
      break;
    }
    case "rug":
      detail = (
        <>
          {R(-hw * 0.92, -hd * 0.92, hw * 1.84, hd * 1.84, sw, { dash: [sw, sw * 0.8] })}
          {R(-hw * 0.82, -hd * 0.82, hw * 1.64, hd * 1.64, sw, { dash: [sw * 0.8, sw] })}
        </>
      );
      break;
    case "other":
      detail = (
        <>
          {L([-hw * 0.85, -hd * 0.85, hw * 0.85, hd * 0.85])}
          {L([hw * 0.85, -hd * 0.85, -hw * 0.85, hd * 0.85])}
        </>
      );
      break;
  }

  return (
    <Group listening={false}>
      {detail}
      {/* subtle front tick, just inside the front edge */}
      {L([-hw * 0.12, hd * 0.94, hw * 0.12, hd * 0.94], sw, undefined, undefined, frontColor)}
    </Group>
  );
}

/* 28×28 thumbnail icons, built from four primitives over a 22×22 frame. */
const frame = <rect key="frame" x={3} y={3} width={22} height={22} rx={1} fill="none" stroke="currentColor" strokeWidth={1.5} />;
const f = (x: number, y: number, w: number, h: number) => (
  <rect key={`f${x}-${y}-${w}`} x={x} y={y} width={w} height={h} fill="currentColor" opacity={0.85} />
);
const o = (x: number, y: number, w: number, h: number) => (
  <rect key={`o${x}-${y}-${w}`} x={x} y={y} width={w} height={h} rx={1} fill="none" stroke="currentColor" strokeWidth={1.3} />
);
const ln = (x1: number, y1: number, x2: number, y2: number, w = 1.3) => (
  <line key={`l${x1}-${y1}-${x2}-${y2}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={w} />
);
const dot = (x: number, y: number) => <circle key={`d${x}-${y}`} cx={x} cy={y} r={1.2} fill="currentColor" />;

const ICONS: Record<FurnitureCategory, React.ReactNode[]> = {
  bed: [frame, f(3, 3, 22, 4), o(5, 10, 7, 4), o(16, 10, 7, 4), ln(4, 18, 24, 18)],
  wardrobe: [frame, ln(9.3, 4, 9.3, 24), ln(18.7, 4, 18.7, 24), ln(5.5, 21, 7.5, 21), ln(14.5, 21, 16.5, 21), ln(20.5, 21, 22.5, 21)],
  desk: [frame, o(9, 4, 10, 5), o(10, 19, 8, 4)],
  sofa: [frame, f(3, 3, 22, 4), f(3, 7, 3, 18), f(22, 7, 3, 18), ln(14, 9, 14, 25)],
  table: [frame, o(6, 6, 16, 16), dot(6, 6), dot(22, 6), dot(6, 22), dot(22, 22)],
  chair: [frame, f(3, 3, 22, 4), o(7, 10, 14, 11)],
  mirror: [frame, ln(8, 20, 17, 8), ln(12, 20, 21, 8)],
  nightstand: [frame, ln(4, 14, 24, 14), ln(11, 21, 17, 21, 1.5)],
  storage: [frame, ln(4, 14, 24, 14), ln(14, 4, 14, 24), ln(9, 20, 9, 22), ln(19, 20, 19, 22)],
  rug: [
    <rect key="r1" x={3} y={3} width={22} height={22} rx={1} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 2" />,
    <rect key="r2" x={6.5} y={6.5} width={15} height={15} rx={1} fill="none" stroke="currentColor" strokeWidth={1.2} strokeDasharray="3 2" />,
  ],
  other: [frame, ln(6, 6, 22, 22), ln(22, 6, 6, 22)],
};

/**
 * Clean 28×28 top-down icon for a catalog item. Uses `currentColor` with
 * subtle opacity, so it works in both light and dark themes.
 */
export function CategoryThumbnail({ category }: { category: FurnitureCategory }) {
  return (
    <svg
      viewBox="0 0 28 28"
      width={28}
      height={28}
      aria-hidden="true"
      fill="none"
      strokeLinecap="round"
      opacity={0.85}
    >
      {ICONS[category]}
    </svg>
  );
}