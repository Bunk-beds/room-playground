import { useEffect, useMemo, useState } from "react";
import type { CatalogItem } from "@/types/room";
import { FurnitureCategorySchema } from "@/types/room";
import { formatDimension } from "@/engine/units";
import type { DisplayUnits } from "@/types/room";
import { CategoryThumbnail } from "./FurnitureArt";

const CATEGORIES: readonly (typeof FurnitureCategorySchema.options)[number][] =
  FurnitureCategorySchema.options;

// The catalog is static seed data: cache the fetch promise at module scope so
// reopening the sheet reuses the list instead of re-downloading 205 items.
let catalogPromise: Promise<CatalogItem[]> | null = null;
function loadCatalog(): Promise<CatalogItem[]> {
  if (!catalogPromise) {
    catalogPromise = fetch("/catalog.uk-eu.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => data as CatalogItem[])
      .catch((e: Error) => {
        catalogPromise = null;
        throw e;
      });
  }
  return catalogPromise;
}

interface CatalogSidebarProps {
  units: DisplayUnits;
  onAdd: (item: CatalogItem) => void;
  onAddCustom: () => void;
}

export function CatalogSidebar({ units, onAdd, onAddCustom }: CatalogSidebarProps) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [retailer, setRetailer] = useState("all");
  const [category, setCategory] = useState("all");
  const [maxWidth, setMaxWidth] = useState("");
  const [maxDepth, setMaxDepth] = useState("");

  useEffect(() => {
    loadCatalog()
      .then((data) => setCatalog(data))
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const mw = maxWidth ? Number(maxWidth) * (units === "m" ? 1000 : units === "cm" ? 10 : 25.4) : Infinity;
    const md = maxDepth ? Number(maxDepth) * (units === "m" ? 1000 : units === "cm" ? 10 : 25.4) : Infinity;
    return catalog.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q) && !item.sku.toLowerCase().includes(q)) return false;
      if (retailer !== "all" && item.retailer !== retailer) return false;
      if (category !== "all" && item.category !== category) return false;
      if (item.widthMm > mw || item.depthMm > md) return false;
      return true;
    });
  }, [catalog, query, retailer, category, maxWidth, maxDepth, units]);

  return (
    <aside className="catalog" aria-label="Furniture catalog">
      <div className="catalog-filters">
        <input
          type="search"
          placeholder="Search catalog"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search catalog"
        />
        <div className="row">
          <select value={retailer} onChange={(e) => setRetailer(e.target.value)} aria-label="Filter by retailer">
            <option value="all">All retailers</option>
            <option value="ikea">IKEA</option>
            <option value="jysk">JYSK</option>
            <option value="argos">Argos</option>
            <option value="wayfair">Wayfair</option>
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="row">
          <input
            type="number"
            min={0}
            placeholder={`Max width (${units})`}
            value={maxWidth}
            onChange={(e) => setMaxWidth(e.target.value)}
            aria-label="Maximum width filter"
          />
          <input
            type="number"
            min={0}
            placeholder={`Max depth (${units})`}
            value={maxDepth}
            onChange={(e) => setMaxDepth(e.target.value)}
            aria-label="Maximum depth filter"
          />
        </div>
        <button onClick={onAddCustom}>+ Custom furniture</button>
      </div>
      <div className="catalog-list">
        {loadError && <p className="notice">Catalog failed to load: {loadError}</p>}
        {!loadError && filtered.length === 0 && <p className="notice">No items match these filters.</p>}
        {filtered.map((item) => (
          <button key={item.id} className="catalog-item" onClick={() => onAdd(item)}>
            <span className="catalog-thumb">
              <CategoryThumbnail category={item.category} />
            </span>
            <span className="catalog-text">
              <span className="name">{item.name}</span>
              <span className="meta">
                {item.retailer} · {formatDimension(item.widthMm, units)} × {formatDimension(item.depthMm, units)} · {item.category}
              </span>
            </span>
          </button>
        ))}
      </div>
      <p className="notice" style={{ margin: 8, marginBottom: 0 }}>
        Dimensions are curated seed data. Verify exact retailer dimensions before purchasing.
      </p>
    </aside>
  );
}