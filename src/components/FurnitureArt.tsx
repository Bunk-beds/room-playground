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
 * Crisp, subtle top-down architectural linework for a furniture item.
 * Local coords: x in [-widthMm/2, widthMm/2], y in [-depthMm/2, depthMm/2];
 * semantic front is +y, back/headboard is -y. Drawn above the parent fill,
 * never interactive, so it sits quietly under the label pill.
 */
export function FurnitureShape({
  category,
  widthMm,
  depthMm,
  stroke,
  frontColor,
}: FurnitureShapeProps) {
  const w = widthMm;
  const d = depthMm;
  if (!(w > 0) || !(d > 0)) return <Group listening={false} />;

  const hw = w / 2;
  const hd = d / 2;
  // Stroke widths stay in 12–20 mm regardless of item size.
  const sw = Math.min(18, Math.max(12, Math.min(w, d) / 80));
  const swThick = Math.min(20, Math.max(sw, sw * 1.25));

  const L = (
    points: number[],
    width: number = sw,
    dash?: number[],
    key?: number,
    color: string = stroke,
  ) => (
    <Line
      key={key}
      points={points}
      stroke={color}
      strokeWidth={width}
      opacity={0.45}
      listening={false}
      dash={dash}
    />
  );

  const R = (
    x: number,
    y: number,
    width: number,
    height: number,
    widthPx: number = sw,
    extra?: { cornerRadius?: number; dash?: number[] },
  ) => (
    <Rect
      x={x}
      y={y}
      width={width}
      height={height}
      stroke={stroke}
      strokeWidth={widthPx}
      opacity={0.45}
      listening={false}
      fill="transparent"
      cornerRadius={extra?.cornerRadius}
      dash={extra?.dash}
    />
  );

  const C = (x: number, y: number) => (
    <Circle
      x={x}
      y={y}
      radius={sw * 0.8}
      fill={stroke}
      stroke="transparent"
      opacity={0.45}
      listening={false}
    />
  );

  let detail: React.ReactNode;
  switch (category) {
    case "bed":
      detail = (
        <>
          {/* headboard bar at the back (-y) */}
          {R(-hw * 0.92, -hd, hw * 1.84, hd * 0.12, swThick)}
          {/* two rounded pillows near the headboard */}
          {R(-hw * 0.82, -hd * 0.92, hw * 0.7, hd * 0.26, sw, {
            cornerRadius: Math.min(hw, hd) * 0.04,
          })}
          {R(hw * 0.12, -hd * 0.92, hw * 0.7, hd * 0.26, sw, {
            cornerRadius: Math.min(hw, hd) * 0.04,
          })}
          {/* duvet fold line across the middle */}
          {L([-hw * 0.95, 0, hw * 0.95, 0])}
        </>
      );
      break;

    case "sofa": {
      const dividers = w > 1500 ? [-hw / 3, hw / 3] : [0];
      detail = (
        <>
          {/* thick backrest along the back */}
          {R(-hw * 0.95, -hd, hw * 1.9, hd * 0.18, swThick)}
          {/* armrests */}
          {R(-hw, -hd * 0.75, hw * 0.14, hd * 1.55, swThick)}
          {R(hw * 0.86, -hd * 0.75, hw * 0.14, hd * 1.55, swThick)}
          {/* seat / back boundary */}
          {L([-hw * 0.86, -hd * 0.6, hw * 0.86, -hd * 0.6])}
          {/* seat-cushion dividers */}
          {dividers.map((x, i) => (
            <Line
              key={i}
              points={[x, -hd * 0.6, x, hd * 0.85]}
              stroke={stroke}
              strokeWidth={sw}
              opacity={0.45}
              listening={false}
            />
          ))}
        </>
      );
      break;
    }

    case "wardrobe": {
      const doorCount = w > 1800 ? 3 : w > 1000 ? 2 : 1;
      const dividers =
        doorCount === 3 ? [-hw / 3, hw / 3] : doorCount === 2 ? [0] : [];
      const doorCenters =
        doorCount === 3
          ? [-2 * hw / 3, 0, 2 * hw / 3]
          : doorCount === 2
            ? [-hw / 2, hw / 2]
            : [0];
      detail = (
        <>
          {/* door front plane near the front (+y) */}
          {L([-hw * 0.92, hd * 0.4, hw * 0.92, hd * 0.4])}
          {/* vertical door dividers running toward the front */}
          {dividers.map((x, i) => (
            <Line
              key={i}
              points={[x, hd * 0.4, x, hd * 0.95]}
              stroke={stroke}
              strokeWidth={sw}
              opacity={0.45}
              listening={false}
            />
          ))}
          {/* tiny handle ticks, one per door */}
          {doorCenters.map((x, i) => (
            <Line
              key={i}
              points={[x - hw * 0.05, hd * 0.85, x + hw * 0.05, hd * 0.85]}
              stroke={stroke}
              strokeWidth={sw}
              opacity={0.45}
              listening={false}
            />
          ))}
        </>
      );
      break;
    }

    case "desk":
      detail = (
        <>
          {/* inset desktop */}
          {R(-hw * 0.92, -hd * 0.92, hw * 1.84, hd * 1.84)}
          {/* monitor / mat rectangle near the back */}
          {R(-hw * 0.35, -hd * 0.85, hw * 0.7, hd * 0.28)}
          {/* chair-seat hint at the front */}
          {R(-hw * 0.28, hd * 0.55, hw * 0.56, hd * 0.32)}
        </>
      );
      break;

    case "table":
      detail = (
        <>
          {/* inset tabletop border */}
          {R(-hw * 0.9, -hd * 0.9, hw * 1.8, hd * 1.8)}
          {/* corner leg dots */}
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
          {/* thick backrest at the back, with a padding line */}
          {R(-hw * 0.8, -hd, hw * 1.6, hd * 0.2, swThick)}
          {L([-hw * 0.7, -hd * 0.32, hw * 0.7, -hd * 0.32])}
          {/* seat-cushion inset */}
          {R(-hw * 0.65, -hd * 0.5, hw * 1.3, hd * 1.3)}
        </>
      );
      break;

    case "mirror":
      detail = (
        <>
          {/* thin frame */}
          {R(-hw * 0.94, -hd * 0.94, hw * 1.88, hd * 1.88)}
          {/* diagonal reflective sheen */}
          {L([-hw * 0.7, -hd * 0.7, hw * 0.2, hd * 0.7])}
          {L([-hw * 0.2, -hd * 0.7, hw * 0.7, hd * 0.7])}
        </>
      );
      break;

    case "nightstand":
      detail = (
        <>
          {/* top inset */}
          {R(-hw * 0.92, -hd * 0.92, hw * 1.84, hd * 1.84)}
          {/* drawer plane */}
          {L([-hw * 0.85, hd * 0.4, hw * 0.85, hd * 0.4])}
          {/* drawer pull near the front */}
          {L([-hw * 0.2, hd * 0.8, hw * 0.2, hd * 0.8], swThick)}
        </>
      );
      break;

    case "storage": {
      const centers = w >= 900 ? [-hw / 2, hw / 2] : [0];
      detail = (
        <>
          {/* shelf / cabinet dividers */}
          {L([-hw * 0.92, -hd * 0.33, hw * 0.92, -hd * 0.33])}
          {L([-hw * 0.92, hd * 0.33, hw * 0.92, hd * 0.33])}
          {w >= 900 && L([0, -hd * 0.9, 0, hd * 0.9])}
          {/* handle ticks on the front */}
          {centers.map((x, i) => (
            <Line
              key={i}
              points={[x, hd * 0.8, x, hd * 0.92]}
              stroke={stroke}
              strokeWidth={sw}
              opacity={0.45}
              listening={false}
            />
          ))}
        </>
      );
      break;
    }

    case "rug":
      detail = (
        <>
          {/* dashed inner woven border, two passes */}
          {R(-hw * 0.92, -hd * 0.92, hw * 1.84, hd * 1.84, sw, {
            dash: [sw, sw * 0.8],
          })}
          {R(-hw * 0.82, -hd * 0.82, hw * 1.64, hd * 1.64, sw, {
            dash: [sw * 0.8, sw],
          })}
        </>
      );
      break;

    case "other":
      detail = (
        <>
          {/* corner-to-corner cross placeholder */}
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

function iconFor(category: FurnitureCategory) {
  const outer = {
    x: 3,
    y: 3,
    width: 22,
    height: 22,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
  } as const;
  switch (category) {
    case "bed":
      return (
        <>
          <rect {...outer} rx={1} />
          <rect x={3} y={3} width={22} height={4} fill="currentColor" opacity={0.85} />
          <rect x={5} y={10} width={7} height={4} rx={1} fill="none" stroke="currentColor" strokeWidth={1.3} />
          <rect x={16} y={10} width={7} height={4} rx={1} fill="none" stroke="currentColor" strokeWidth={1.3} />
          <line x1={4} y1={18} x2={24} y2={18} stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "wardrobe":
      return (
        <>
          <rect {...outer} rx={1} />
          <line x1={9.3} y1={4} x2={9.3} y2={24} stroke="currentColor" strokeWidth={1.3} />
          <line x1={18.7} y1={4} x2={18.7} y2={24} stroke="currentColor" strokeWidth={1.3} />
          <line x1={5.5} y1={21} x2={7.5} y2={21} stroke="currentColor" strokeWidth={1.3} />
          <line x1={14.5} y1={21} x2={16.5} y2={21} stroke="currentColor" strokeWidth={1.3} />
          <line x1={20.5} y1={21} x2={22.5} y2={21} stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "desk":
      return (
        <>
          <rect {...outer} rx={1} />
          <rect x={9} y={4} width={10} height={5} fill="none" stroke="currentColor" strokeWidth={1.3} />
          <rect x={10} y={19} width={8} height={4} fill="none" stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "sofa":
      return (
        <>
          <rect {...outer} rx={1} />
          <rect x={3} y={3} width={22} height={4} fill="currentColor" opacity={0.85} />
          <rect x={3} y={7} width={3} height={18} fill="currentColor" opacity={0.85} />
          <rect x={22} y={7} width={3} height={18} fill="currentColor" opacity={0.85} />
          <line x1={14} y1={9} x2={14} y2={25} stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "table":
      return (
        <>
          <rect {...outer} rx={1} />
          <rect x={6} y={6} width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.3} />
          <circle cx={6} cy={6} r={1.2} fill="currentColor" />
          <circle cx={22} cy={6} r={1.2} fill="currentColor" />
          <circle cx={6} cy={22} r={1.2} fill="currentColor" />
          <circle cx={22} cy={22} r={1.2} fill="currentColor" />
        </>
      );
    case "chair":
      return (
        <>
          <rect {...outer} rx={1} />
          <rect x={3} y={3} width={22} height={4} fill="currentColor" opacity={0.85} />
          <rect x={7} y={10} width={14} height={11} fill="none" stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "mirror":
      return (
        <>
          <rect {...outer} rx={1} />
          <line x1={8} y1={20} x2={17} y2={8} stroke="currentColor" strokeWidth={1.3} />
          <line x1={12} y1={20} x2={21} y2={8} stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "nightstand":
      return (
        <>
          <rect {...outer} rx={1} />
          <line x1={4} y1={14} x2={24} y2={14} stroke="currentColor" strokeWidth={1.3} />
          <line x1={11} y1={21} x2={17} y2={21} stroke="currentColor" strokeWidth={1.5} />
        </>
      );
    case "storage":
      return (
        <>
          <rect {...outer} rx={1} />
          <line x1={4} y1={14} x2={24} y2={14} stroke="currentColor" strokeWidth={1.3} />
          <line x1={14} y1={4} x2={14} y2={24} stroke="currentColor" strokeWidth={1.3} />
          <line x1={9} y1={20} x2={9} y2={22} stroke="currentColor" strokeWidth={1.3} />
          <line x1={19} y1={20} x2={19} y2={22} stroke="currentColor" strokeWidth={1.3} />
        </>
      );
    case "rug":
      return (
        <>
          <rect x={3} y={3} width={22} height={22} rx={1} fill="none" stroke="currentColor" strokeWidth={1.5} strokeDasharray="3 2" />
          <rect x={6.5} y={6.5} width={15} height={15} rx={1} fill="none" stroke="currentColor" strokeWidth={1.2} strokeDasharray="3 2" />
        </>
      );
    case "other":
      return (
        <>
          <rect {...outer} rx={1} />
          <line x1={6} y1={6} x2={22} y2={22} stroke="currentColor" strokeWidth={1.3} />
          <line x1={22} y1={6} x2={6} y2={22} stroke="currentColor" strokeWidth={1.3} />
        </>
      );
  }
}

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
      {iconFor(category)}
    </svg>
  );
}
