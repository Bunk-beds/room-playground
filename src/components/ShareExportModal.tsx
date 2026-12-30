import { useMemo, useRef, useState, type RefObject } from "react";
import type Konva from "konva";
import { URL_HASH_WARN_CHARS } from "@/types/room";
import type { RoomPlan } from "@/types/room";
import { downloadPlanJson, encodePlanToHash, parsePlanJson } from "@/state/persistence";

interface ShareExportModalProps {
  plan: RoomPlan;
  stageRef: RefObject<Konva.Stage | null>;
  onImport: (plan: RoomPlan) => void;
  /** Hands the stage raster to App, which shows the print document. */
  onPrint: (image: string) => void;
  onClose: () => void;
}

export function ShareExportModal({ plan, stageRef, onImport, onPrint, onClose }: ShareExportModalProps) {
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const { shareUrl, tooLong } = useMemo(() => {
    const { hash, tooLong } = encodePlanToHash(plan);
    return { shareUrl: `${window.location.origin}${window.location.pathname}${hash}`, tooLong };
  }, [plan]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setImportError("Clipboard unavailable. Select the link text and copy manually.");
    }
  };

  const exportPng = () => {
    const stage = stageRef.current;
    if (!stage) return setImportError("Canvas is not ready yet.");
    const url = stage.toDataURL({ mimeType: "image/png", pixelRatio: 2 });
    const a = document.createElement("a");
    a.href = url;
    a.download = "room-plan.png";
    a.click();
  };

  const printPlan = () => {
    const stage = stageRef.current;
    if (!stage) return setImportError("Canvas is not ready yet.");
    onPrint(stage.toDataURL({ mimeType: "image/png", pixelRatio: 2 }));
  };

  const onFile = async (file: File) => {
    const text = await file.text();
    const { plan: imported, error } = parsePlanJson(text);
    if (!imported) return setImportError(error ?? "Import failed");
    onImport(imported);
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Share and export">
      <div className="modal">
        <h2>Share and export</h2>
        <div className="field">
          <label htmlFor="share-url">Share link (plan embedded in the URL)</label>
          <div className="row">
            <input id="share-url" readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
            <button onClick={copyLink} style={{ flex: "0 0 auto" }}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          {tooLong && (
            <p className="notice">
              This link is longer than {URL_HASH_WARN_CHARS} characters. Some chat apps and email clients truncate very long links.
            </p>
          )}
        </div>
        <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
          <button onClick={() => downloadPlanJson(plan)}>Download JSON</button>
          <button onClick={exportPng}>Export PNG</button>
          <button aria-label="Print or save the plan as PDF" onClick={printPlan}>
            Print / Save PDF
          </button>
          <button onClick={() => fileRef.current?.click()}>Import JSON</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onFile(file);
              e.target.value = "";
            }}
          />
        </div>
        {importError && <p className="notice">{importError}</p>}
        <div className="modal-actions">
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}