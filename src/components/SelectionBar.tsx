import { useState } from "react";
import type { DisplayUnits, PlacedFurniture } from "@/types/room";
import { formatDimension } from "@/engine/units";
import { normalizeDeg } from "@/engine/elementEdit";
import { isPlacementExempt } from "@/engine/placement";

export interface SelectionBarProps {
  item: PlacedFurniture;
  units: DisplayUnits;
  // Skirting-aware gap in mm from the caller; the bar has no room plan.
  wallGapMm?: number;
  onRotate: (deltaDeg: number) => void;
  onSetRotation: (deg: number) => void;
  onAlignWall?: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function SelectionBar({ item, units, wallGapMm, onRotate, onSetRotation, onAlignWall, onDuplicate, onDelete }: SelectionBarProps) {
  const dims = `${formatDimension(item.widthMm, units)} × ${formatDimension(item.depthMm, units)}`;

  // Draft angle, re-synced during render (React's derived-state pattern)
  // whenever the stored rotation changes (drag, rotate buttons).
  const [angleDraft, setAngleDraft] = useState(String(normalizeDeg(item.rotationDeg)));
  const [syncedDeg, setSyncedDeg] = useState(item.rotationDeg);
  if (syncedDeg !== item.rotationDeg) {
    setSyncedDeg(item.rotationDeg);
    setAngleDraft(String(normalizeDeg(item.rotationDeg)));
  }

  const commit = (raw: string) => {
    const v = Number(raw);
    if (!Number.isFinite(v)) {
      setAngleDraft(String(normalizeDeg(item.rotationDeg)));
      return;
    }
    onSetRotation(normalizeDeg(Math.round(v)));
  };

  return (
    <div
      className="selection-bar"
      role="toolbar"
      aria-label="Selected item controls"
    >
      {/* no width cap: the bar has room at desktop widths, and at narrow
          widths flex-wrap keeps the layout stable; the title tooltip covers
          any label that still does not fit */}
      <span
        title={item.label}
        style={{
          minWidth: 0,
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
      {wallGapMm !== undefined && wallGapMm > 1 && !isPlacementExempt(item) && (
        <span className="small" title="Distance to the nearest wall face" style={{ whiteSpace: "nowrap" }}>
          wall gap: {formatDimension(Math.round(wallGapMm), units)}
        </span>
      )}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }} title="Rotation angle">
        <input
          type="number"
          aria-label="Rotation angle in degrees"
          min={0}
          max={359}
          step={1}
          value={angleDraft}
          onChange={(e) => setAngleDraft(e.target.value)}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 15 : 1;
            if (e.key === "ArrowUp" || e.key === "ArrowRight") {
              e.preventDefault();
              setAngleDraft((d) => String(normalizeDeg((Number(d) || 0) + step)));
            } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
              e.preventDefault();
              setAngleDraft((d) => String(normalizeDeg((Number(d) || 0) - step)));
            } else if (e.key === "Enter") {
              commit(e.currentTarget.value);
            }
          }}
          onBlur={(e) => commit(e.currentTarget.value)}
          style={{ width: "4.5ch", textAlign: "right", paddingInline: 4 }}
        />
        <span aria-hidden="true">°</span>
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
      {onAlignWall && (
        <button onClick={onAlignWall} aria-label="Align to wall">
          Align to wall
        </button>
      )}
      <button onClick={onDuplicate}>Duplicate</button>
      <button onClick={onDelete} aria-label="Delete item">
        Delete
      </button>
    </div>
  );
}