import type { DisplayUnits, PlacedFurniture } from "@/types/room";
import { formatDimension } from "@/engine/units";

export interface SelectionBarProps {
  item: PlacedFurniture;
  units: DisplayUnits;
  onRotate: (deltaDeg: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function SelectionBar({ item, units, onRotate, onDuplicate, onDelete }: SelectionBarProps) {
  const dims = `${formatDimension(item.widthMm, units)} × ${formatDimension(item.depthMm, units)}`;

  return (
    <div
      className="selection-bar"
      role="toolbar"
      aria-label="Selected item controls"
    >
      <span
        title={item.label}
        style={{
          maxWidth: 120,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          fontWeight: 600,
        }}
      >
        {item.label}
      </span>
      <span className="small" title="Width × depth" style={{ whiteSpace: "nowrap" }}>
        {dims}
      </span>
      <button onClick={() => onRotate(-15)} aria-label="Rotate 15 degrees counter-clockwise">
        ↺ 15°
      </button>
      <button onClick={() => onRotate(15)} aria-label="Rotate 15 degrees clockwise">
        ↻ 15°
      </button>
      <button onClick={() => onRotate(90)} aria-label="Rotate 90 degrees clockwise">
        ↻ 90°
      </button>
      <button onClick={onDuplicate}>Duplicate</button>
      <button onClick={onDelete} aria-label="Delete item">
        Delete
      </button>
    </div>
  );
}