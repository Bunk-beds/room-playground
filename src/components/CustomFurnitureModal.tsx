import { useState } from "react";
import type { FurnitureCategory } from "@/types/room";

export interface CustomFurnitureDraft {
  label: string;
  category: FurnitureCategory;
  layer: "floor" | "obstacle";
  widthMm: number;
  depthMm: number;
  frontClearanceMm: number;
}

interface CustomFurnitureModalProps {
  onConfirm: (draft: CustomFurnitureDraft) => void;
  onCancel: () => void;
}

const CATEGORIES: FurnitureCategory[] = [
  "bed",
  "wardrobe",
  "desk",
  "sofa",
  "table",
  "chair",
  "mirror",
  "storage",
  "nightstand",
  "rug",
  "other",
];

export function CustomFurnitureModal({ onConfirm, onCancel }: CustomFurnitureModalProps) {
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState<FurnitureCategory>("other");
  const [layer, setLayer] = useState<"floor" | "obstacle">("obstacle");
  const [widthCm, setWidthCm] = useState("80");
  const [depthCm, setDepthCm] = useState("60");
  const [clearanceCm, setClearanceCm] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const w = Number(widthCm) * 10;
    const d = Number(depthCm) * 10;
    const c = Number(clearanceCm) * 10;
    if (!label.trim()) return setError("Give the item a label.");
    if (!Number.isFinite(w) || w < 100 || w > 5000) return setError("Width must be 10 to 500 cm.");
    if (!Number.isFinite(d) || d < 100 || d > 5000) return setError("Depth must be 10 to 500 cm.");
    if (!Number.isFinite(c) || c < 0 || c > 200) return setError("Clearance must be 0 to 200 cm.");
    onConfirm({
      label: label.trim().slice(0, 60),
      category,
      layer,
      widthMm: Math.round(w),
      depthMm: Math.round(d),
      frontClearanceMm: Math.round(c),
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Add custom furniture">
      <div className="modal">
        <h2>Custom furniture</h2>
        <div className="field">
          <label htmlFor="cf-label">Label</label>
          <input id="cf-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="cf-category">Category</label>
            <select id="cf-category" value={category} onChange={(e) => setCategory(e.target.value as FurnitureCategory)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cf-layer">Layer</label>
            <select id="cf-layer" value={layer} onChange={(e) => setLayer(e.target.value as "floor" | "obstacle")}>
              <option value="obstacle">Obstacle</option>
              <option value="floor">Floor (rug etc.)</option>
            </select>
          </div>
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="cf-width">Width (cm)</label>
            <input id="cf-width" type="number" min={10} max={500} value={widthCm} onChange={(e) => setWidthCm(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="cf-depth">Depth (cm)</label>
            <input id="cf-depth" type="number" min={10} max={500} value={depthCm} onChange={(e) => setDepthCm(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="cf-clear">Front clearance (cm)</label>
            <input
              id="cf-clear"
              type="number"
              min={0}
              max={200}
              value={clearanceCm}
              onChange={(e) => setClearanceCm(e.target.value)}
            />
          </div>
        </div>
        {error && <p className="notice">{error}</p>}
        <div className="modal-actions">
          <button onClick={onCancel}>Cancel</button>
          <button className="primary" onClick={submit}>
            Add to room
          </button>
        </div>
      </div>
    </div>
  );
}