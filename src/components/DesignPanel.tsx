import {
  DESIGN_DEFAULTS,
  DESIGN_PRESETS,
  FLOOR_PATTERNS,
  FLOOR_SLOPE_AXES,
  WALL_PATTERNS,
  WINDOW_GLASS,
  type Design,
  type RoomPlan,
} from "@/types/room";

interface DesignPanelProps {
  plan: RoomPlan;
  onDesign: (patch: Partial<Design>) => void;
}

function SwatchRow({ colors, value, label, onSelect }: {
  colors: readonly string[];
  value: string;
  label: string;
  onSelect: (color: string) => void;
}) {
  return (
    <div className="design-swatches" role="group" aria-label={label}>
      {colors.map((c) => (
        <button
          key={c}
          className="design-swatch"
          style={{ background: c }}
          aria-pressed={value.toLowerCase() === c.toLowerCase()}
          aria-label={`${label}: ${c}`}
          onClick={() => onSelect(c)}
        />
      ))}
    </div>
  );
}

function ChipRow({ options, value, label, onSelect }: {
  options: readonly string[];
  value: string;
  label: string;
  onSelect: (value: string) => void;
}) {
  return (
    <div className="design-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} aria-pressed={value === o} onClick={() => onSelect(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

// Inline-flex slider row (accessible label, range input, readout), same
// pattern as the ceiling slider in Room3DView.
function RangeRow({ min, max, step, value, readout, ariaLabel, onChange }: {
  min: number;
  max: number;
  step: number;
  value: number;
  readout: string;
  ariaLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={ariaLabel}
      />
      {readout}
    </label>
  );
}

export function DesignPanel({ plan, onDesign }: DesignPanelProps) {
  const design = plan.design ?? DESIGN_DEFAULTS;
  return (
    <section className="panel" aria-label="Design">
      <details className="design-details" open>
        <summary>Design &amp; Materials</summary>
        <div className="field">
          <span className="design-label" id="dp-wall-color">Wall color</span>
          <SwatchRow colors={DESIGN_PRESETS.wallColors} value={design.wallColor} label="Wall color" onSelect={(wallColor) => onDesign({ wallColor })} />
        </div>
        <div className="field">
          <span className="design-label">Wall pattern</span>
          <ChipRow options={WALL_PATTERNS} value={design.wallPattern} label="Wall pattern" onSelect={(wallPattern) => onDesign({ wallPattern: wallPattern as Design["wallPattern"] })} />
        </div>
        <div className="field">
          <span className="design-label" id="dp-accent-wall">Accent wall</span>
          <select
            className="design-select"
            aria-labelledby="dp-accent-wall"
            value={design.accentWallId ?? ""}
            onChange={(e) => onDesign({ accentWallId: e.target.value || null })}
          >
            <option value="">None</option>
            {plan.walls.map((w) => (
              <option key={w.wallId} value={w.wallId}>{w.wallId}</option>
            ))}
          </select>
          <p className="small">Pick a wall, then choose its accent color below.</p>
        </div>
        <div className="field">
          <span className="design-label">Accent color</span>
          <SwatchRow colors={DESIGN_PRESETS.accentColors} value={design.accentColor} label="Accent color" onSelect={(accentColor) => onDesign({ accentColor })} />
        </div>
        <div className="field">
          <span className="design-label">Floor color</span>
          <SwatchRow colors={DESIGN_PRESETS.floorColors} value={design.floorColor} label="Floor color" onSelect={(floorColor) => onDesign({ floorColor })} />
        </div>
        <div className="field">
          <span className="design-label">Floor pattern</span>
          <ChipRow options={FLOOR_PATTERNS} value={design.floorPattern} label="Floor pattern" onSelect={(floorPattern) => onDesign({ floorPattern: floorPattern as Design["floorPattern"] })} />
        </div>
        <div className="field">
          <span className="design-label">Window frame</span>
          <SwatchRow colors={DESIGN_PRESETS.windowFrameColors} value={design.windowFrame} label="Window frame color" onSelect={(windowFrame) => onDesign({ windowFrame })} />
        </div>
        <div className="field">
          <span className="design-label">Window glass</span>
          <ChipRow options={WINDOW_GLASS} value={design.windowGlass} label="Window glass" onSelect={(windowGlass) => onDesign({ windowGlass: windowGlass as Design["windowGlass"] })} />
        </div>
        <div className="field">
          <span className="design-label">Window mullions</span>
          <ChipRow options={["0", "1", "2"]} value={String(design.windowMullions)} label="Window mullions" onSelect={(v) => onDesign({ windowMullions: Number(v) as Design["windowMullions"] })} />
        </div>
        <div className="field">
          <span className="design-label">Door color</span>
          <SwatchRow colors={DESIGN_PRESETS.doorColors} value={design.doorColor} label="Door color" onSelect={(doorColor) => onDesign({ doorColor })} />
        </div>
        <div className="field">
          <span className="design-label" id="dp-skirting">Skirting</span>
          <RangeRow
            min={0}
            max={50}
            step={1}
            value={design.skirtingMm}
            readout={`${design.skirtingMm} mm`}
            ariaLabel="Skirting thickness in millimetres"
            onChange={(skirtingMm) => onDesign({ skirtingMm })}
          />
        </div>
        <div className="field">
          <span className="design-label" id="dp-floor-slope">Floor slope</span>
          <RangeRow
            min={0}
            max={15}
            step={0.5}
            value={design.floorSlopeDeg}
            readout={`${design.floorSlopeDeg}°`}
            ariaLabel="Floor slope in degrees"
            onChange={(floorSlopeDeg) => onDesign({ floorSlopeDeg })}
          />
          {/* Axis is meaningless at 0 slope, so the chips only appear once a slope is set */}
          {design.floorSlopeDeg > 0 && (
            <ChipRow options={FLOOR_SLOPE_AXES} value={design.floorSlopeAxis} label="Floor slope axis" onSelect={(v) => onDesign({ floorSlopeAxis: v as Design["floorSlopeAxis"] })} />
          )}
        </div>
      </details>
    </section>
  );
}