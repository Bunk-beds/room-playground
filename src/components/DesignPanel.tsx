import { DESIGN_DEFAULTS, DESIGN_PRESETS, type Design, type RoomPlan } from "@/types/room";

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
          <ChipRow options={["plain", "stripe", "dot", "panel"]} value={design.wallPattern} label="Wall pattern" onSelect={(wallPattern) => onDesign({ wallPattern: wallPattern as Design["wallPattern"] })} />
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
          <ChipRow options={["plain", "wood", "tile", "concrete"]} value={design.floorPattern} label="Floor pattern" onSelect={(floorPattern) => onDesign({ floorPattern: floorPattern as Design["floorPattern"] })} />
        </div>
        <div className="field">
          <span className="design-label">Window frame</span>
          <SwatchRow colors={DESIGN_PRESETS.windowFrameColors} value={design.windowFrame} label="Window frame color" onSelect={(windowFrame) => onDesign({ windowFrame })} />
        </div>
        <div className="field">
          <span className="design-label">Window glass</span>
          <ChipRow options={["clear", "tinted", "frosted"]} value={design.windowGlass} label="Window glass" onSelect={(windowGlass) => onDesign({ windowGlass: windowGlass as Design["windowGlass"] })} />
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
          {/* Same inline-flex slider pattern as the ceiling slider in Room3DView */}
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <input
              type="range"
              min={0}
              max={50}
              step={1}
              value={design.skirtingMm}
              onChange={(e) => onDesign({ skirtingMm: Number(e.target.value) })}
              aria-label="Skirting thickness in millimetres"
            />
            {design.skirtingMm} mm
          </label>
        </div>
        <div className="field">
          <span className="design-label" id="dp-floor-slope">Floor slope</span>
          {/* Same inline-flex slider pattern as the Skirting field */}
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <input
              type="range"
              min={0}
              max={15}
              step={0.5}
              value={design.floorSlopeDeg}
              onChange={(e) => onDesign({ floorSlopeDeg: Number(e.target.value) })}
              aria-label="Floor slope in degrees"
            />
            {design.floorSlopeDeg}°
          </label>
          {/* Axis is meaningless at 0 slope, so the chips only appear once a slope is set */}
          {design.floorSlopeDeg > 0 && (
            <ChipRow options={["x", "y"]} value={design.floorSlopeAxis} label="Floor slope axis" onSelect={(v) => onDesign({ floorSlopeAxis: v as Design["floorSlopeAxis"] })} />
          )}
        </div>
      </details>
    </section>
  );
}