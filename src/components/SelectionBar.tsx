import { useState } from "react";
import type { DisplayUnits, PlacedFurniture } from "@/types/room";
import { formatDimension } from "@/engine/units";

export interface SelectionBarProps {
  item: PlacedFurniture;
  units: DisplayUnits;
  onRotate: (deltaDeg: number) => void;
  onResize: (widthMm: number, depthMm: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

// DimensionMmSchema caps at 5000 mm, so clamp to 10–500 cm even though the
// panel nominally allows up to 600 cm — anything wider would fail plan validation.
const MIN_CM = 10;
const MAX_CM = 500;

const clampCm = (v: number) => Math.min(MAX_CM, Math.max(MIN_CM, Math.round(v)));

export function SelectionBar({ item, units, onRotate, onResize, onDuplicate, onDelete }: SelectionBarProps) {
  // Draft strings keyed to the instance so switching selection resets the fields
  // without an effect; commit on blur or Enter.
  const [draft, setDraft] = useState<{ id: string; w: string; d: string }>({
    id: item.instanceId,
    w: String(Math.round(item.widthMm / 10)),
    d: String(Math.round(item.depthMm / 10)),
  });
  const wCm = draft.id === item.instanceId ? draft.w : String(Math.round(item.widthMm / 10));
  const dCm = draft.id === item.instanceId ? draft.d : String(Math.round(item.depthMm / 10));

  const commit = (rawW: string, rawD: string) => {
    const wNum = Number(rawW);
    const dNum = Number(rawD);
    const w = clampCm(Number.isFinite(wNum) && wNum > 0 ? wNum : item.widthMm / 10);
    const d = clampCm(Number.isFinite(dNum) && dNum > 0 ? dNum : item.depthMm / 10);
    setDraft({ id: item.instanceId, w: String(w), d: String(d) });
    if (w * 10 !== item.widthMm || d * 10 !== item.depthMm) onResize(w * 10, d * 10);
  };

  const btnStyle = { minHeight: 44, minWidth: 44 } as const;
  const dimTitle = `${formatDimension(item.widthMm, units)} × ${formatDimension(item.depthMm, units)}`;

  return (
    <div
      className="selection-bar"
      role="toolbar"
      aria-label="Selected item controls"
      style={{
        position: "fixed",
        left: "50%",
        transform: "translateX(-50%)",
        bottom: 16,
        zIndex: 20,
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "6px 10px",
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 10,
        boxShadow: "var(--shadow)",
        maxWidth: "min(94vw, 640px)",
      }}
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
      <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span className="small">W</span>
        <input
          type="number"
          inputMode="numeric"
          min={MIN_CM}
          max={MAX_CM}
          step={1}
          aria-label="Width in centimetres"
          title={dimTitle}
          value={wCm}
          onChange={(e) => setDraft({ id: item.instanceId, w: e.target.value, d: dCm })}
          onBlur={() => commit(wCm, dCm)}
          onKeyDown={(e) => e.key === "Enter" && commit(wCm, dCm)}
          style={{ width: 56 }}
        />
      </label>
      <span aria-hidden="true">×</span>
      <label style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <span className="small">D</span>
        <input
          type="number"
          inputMode="numeric"
          min={MIN_CM}
          max={MAX_CM}
          step={1}
          aria-label="Depth in centimetres"
          title={dimTitle}
          value={dCm}
          onChange={(e) => setDraft({ id: item.instanceId, w: wCm, d: e.target.value })}
          onBlur={() => commit(wCm, dCm)}
          onKeyDown={(e) => e.key === "Enter" && commit(wCm, dCm)}
          style={{ width: 56 }}
        />
      </label>
      <button style={btnStyle} onClick={() => onRotate(-15)} aria-label="Rotate 15 degrees counter-clockwise">
        ↺ 15°
      </button>
      <button style={btnStyle} onClick={() => onRotate(15)} aria-label="Rotate 15 degrees clockwise">
        ↻ 15°
      </button>
      <button style={btnStyle} onClick={() => onRotate(90)} aria-label="Rotate 90 degrees clockwise">
        ↻ 90°
      </button>
      <button onClick={onDuplicate}>Duplicate</button>
      <button onClick={onDelete} aria-label="Delete item">
        Delete
      </button>
    </div>
  );
}