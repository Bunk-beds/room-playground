import type { ArchitecturalElement, RoomPlan } from "@/types/room";
import { formatDimension } from "@/engine/units";
import { wallLengthMm } from "@/engine/wallEdit";

export interface ElementsPanelProps {
  plan: RoomPlan;
  /** Shared canvas selection: clicking an element on the canvas selects it here. */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onAddElement: (el: ArchitecturalElement) => void;
  onUpdateElement: (id: string, patch: Partial<ArchitecturalElement>) => void;
  onRemoveElement: (id: string) => void;
}

const TYPE_LABEL: Record<ArchitecturalElement["type"], string> = {
  door: "Door",
  window: "Window",
  radiator: "Radiator",
  pillar: "Pillar",
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function newElement(type: ArchitecturalElement["type"], plan: RoomPlan): ArchitecturalElement {
  const id = `el-${Date.now().toString(36)}`;
  if (type === "pillar") {
    // Room centre: average of wall corner points.
    const pts = plan.walls.flatMap((w) => [w.startMm, w.endMm]);
    const cx = Math.round(pts.reduce((s, p) => s + p.x, 0) / pts.length);
    const cy = Math.round(pts.reduce((s, p) => s + p.y, 0) / pts.length);
    return { id, type, xMm: cx, yMm: cy, widthMm: 300, depthMm: 300 };
  }
  const wall = plan.walls[0]!; // schema guarantees >= 3 walls
  const widthMm = type === "door" ? 900 : type === "window" ? 1200 : 800;
  const el: ArchitecturalElement = {
    id,
    type,
    wallId: wall.wallId,
    offsetMm: Math.max(0, Math.round((wallLengthMm(wall) - widthMm) / 2)),
    widthMm,
  };
  if (type === "door") {
    el.doorType = "hinged";
    el.swingDirection = "inward";
    el.hingeSide = "left";
  }
  return el;
}

export function ElementsPanel({ plan, selectedId, onSelect, onAddElement, onUpdateElement, onRemoveElement }: ElementsPanelProps) {
  const units = plan.unitsDisplay;
  const elements = plan.architecturalElements;
  const selected = elements.find((el) => el.id === selectedId) ?? null;

  return (
    <section className="panel" aria-label="Doors and windows">
      <details className="panel-details" open>
      <summary>Doors &amp; Windows</summary>
      <div className="row" style={{ flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {(["door", "window", "radiator", "pillar"] as const).map((type) => (
          <button key={type} className="quick-add" onClick={() => onAddElement(newElement(type, plan))}>
            + {TYPE_LABEL[type]}
          </button>
        ))}
      </div>

      {elements.length === 0 ? (
        <p className="small">No openings yet. Add a door, window, radiator or pillar above.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          {elements.map((el) => (
            <li key={el.id} style={{ display: "flex", gap: 4, alignItems: "stretch" }}>
              <button
                style={{ flex: 1, textAlign: "left", borderColor: el.id === selectedId ? "var(--select)" : undefined }}
                aria-pressed={el.id === selectedId}
                onClick={() => onSelect(el.id === selectedId ? null : el.id)}
              >
                {TYPE_LABEL[el.type]} · {formatDimension(el.widthMm, units)}
              </button>
              <button
                aria-label={`Remove ${TYPE_LABEL[el.type].toLowerCase()}`}
                onClick={() => {
                  onRemoveElement(el.id);
                  if (selectedId === el.id) onSelect(null);
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <div style={{ marginTop: 10, borderTop: "1px solid var(--border)", paddingTop: 8 }}>
          {selected.type !== "pillar" && (
            <>
              <div className="field">
                <label htmlFor="ep-wall">Wall</label>
                <select
                  id="ep-wall"
                  value={selected.wallId ?? plan.walls[0]!.wallId}
                  onChange={(e) => onUpdateElement(selected.id, { wallId: e.target.value })}
                >
                  {plan.walls.map((w, i) => (
                    <option key={w.wallId} value={w.wallId}>
                      Wall {i + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="ep-offset">
                  Offset along wall ({formatDimension(selected.offsetMm ?? 0, units)})
                </label>
                <input
                  id="ep-offset"
                  type="range"
                  min={0}
                  max={Math.max(
                    0,
                    wallLengthMm(plan.walls.find((w) => w.wallId === selected.wallId) ?? plan.walls[0]!) - selected.widthMm
                  )}
                  step={10}
                  value={selected.offsetMm ?? 0}
                  onChange={(e) => onUpdateElement(selected.id, { offsetMm: Number(e.target.value) })}
                />
              </div>
            </>
          )}
          <div className="field">
            <label htmlFor="ep-width">Width (cm)</label>
            <input
              id="ep-width"
              type="number"
              min={10}
              max={2500}
              value={Math.round(selected.widthMm / 10)}
              onChange={(e) => {
                const cm = Number(e.target.value);
                if (Number.isFinite(cm)) onUpdateElement(selected.id, { widthMm: clamp(Math.round(cm), 10, 2500) * 10 });
              }}
            />
          </div>

          {selected.type === "door" && (
            <>
              <div className="field">
                <label htmlFor="ep-doortype">Door type</label>
                <select
                  id="ep-doortype"
                  value={selected.doorType ?? "hinged"}
                  onChange={(e) => {
                    const doorType = e.target.value as NonNullable<ArchitecturalElement["doorType"]>;
                    onUpdateElement(selected.id, {
                      doorType,
                      // Schema requires swing + hinge on hinged doors.
                      ...(doorType === "hinged"
                        ? { swingDirection: selected.swingDirection ?? "inward", hingeSide: selected.hingeSide ?? "left" }
                        : {}),
                    });
                  }}
                >
                  <option value="hinged">Hinged</option>
                  <option value="sliding">Sliding</option>
                  <option value="opening">Opening</option>
                </select>
              </div>
              {selected.doorType !== "opening" && (
                <>
                  <div className="field">
                    <label htmlFor="ep-swing">Swing</label>
                    <select
                      id="ep-swing"
                      value={selected.swingDirection ?? "inward"}
                      onChange={(e) => onUpdateElement(selected.id, { swingDirection: e.target.value as "inward" | "outward" })}
                    >
                      <option value="inward">Inward</option>
                      <option value="outward">Outward</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="ep-hinge">Hinge</label>
                    <select
                      id="ep-hinge"
                      value={selected.hingeSide ?? "left"}
                      onChange={(e) => onUpdateElement(selected.id, { hingeSide: e.target.value as "left" | "right" })}
                    >
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                </>
              )}
              <div className="field">
                <label htmlFor="ep-primary">Primary entry</label>
                <input
                  id="ep-primary"
                  type="checkbox"
                  checked={selected.isPrimaryEntry ?? false}
                  onChange={(e) => onUpdateElement(selected.id, { isPrimaryEntry: e.target.checked })}
                />
              </div>
            </>
          )}

          {selected.type === "pillar" && (
            <div className="row" style={{ gap: 6 }}>
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="ep-x">X (cm)</label>
                <input
                  id="ep-x"
                  type="number"
                  value={Math.round((selected.xMm ?? 0) / 10)}
                  onChange={(e) => {
                    const cm = Number(e.target.value);
                    if (Number.isFinite(cm)) onUpdateElement(selected.id, { xMm: cm * 10 });
                  }}
                />
              </div>
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="ep-y">Y (cm)</label>
                <input
                  id="ep-y"
                  type="number"
                  value={Math.round((selected.yMm ?? 0) / 10)}
                  onChange={(e) => {
                    const cm = Number(e.target.value);
                    if (Number.isFinite(cm)) onUpdateElement(selected.id, { yMm: cm * 10 });
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}
      </details>
    </section>
  );
}