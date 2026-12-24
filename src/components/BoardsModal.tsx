import { useState } from "react";
import type { StoredBoard } from "@/state/persistence";

interface BoardsModalProps {
  boards: StoredBoard[];
  activeId: string | null;
  onLoad: (board: StoredBoard) => void;
  onNew: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function BoardsModal({ boards, activeId, onLoad, onNew, onRename, onDelete, onClose }: BoardsModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");

  const commitRename = () => {
    if (editingId) {
      const name = draftName.trim();
      if (name) onRename(editingId, name);
    }
    setEditingId(null);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="My boards" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>My boards</h2>
        <p className="small muted">Boards are saved in this browser. Sharing a link sends the plan itself, not the board.</p>
        <ul className="board-list">
          {boards.map((b) => (
            <li key={b.id} className={b.id === activeId ? "board-row active" : "board-row"}>
              {editingId === b.id ? (
                <input
                  autoFocus
                  aria-label={`Rename board ${b.name}`}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setEditingId(null);
                  }}
                />
              ) : (
                <button
                  className="board-name"
                  onClick={() => onLoad(b)}
                  onDoubleClick={() => {
                    setEditingId(b.id);
                    setDraftName(b.name);
                  }}
                  aria-label={`Open board ${b.name}`}
                >
                  {b.name}
                  {b.id === activeId ? " (current)" : ""}
                </button>
              )}
              <span className="small muted board-date">{new Date(b.updatedAt).toLocaleString()}</span>
              <button
                aria-label={`Rename board ${b.name}`}
                onClick={() => {
                  setEditingId(b.id);
                  setDraftName(b.name);
                }}
              >
                Rename
              </button>
              <button
                aria-label={`Delete board ${b.name}`}
                disabled={boards.length <= 1 && b.id === activeId}
                onClick={() => onDelete(b.id)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="primary" onClick={onNew}>
            New board
          </button>
          <button onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}