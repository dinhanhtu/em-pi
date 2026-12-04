import { useState } from "react";
import type { Snippet } from "../types.ts";

interface Props {
  list: Snippet[];
  direct: boolean;
  error: string | null;
  onDirect: (on: boolean) => void;
  onAdd: (text: string) => Promise<void>;
  onEdit: (id: string, text: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
}

/** Add, change and remove the saved messages. Each change is saved on the server at once, so every device has the same ones. */
export function SnippetsPanel({ list, direct, error, onDirect, onAdd, onEdit, onRemove, onClose }: Props) {
  const [adding, setAdding] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const add = async () => {
    try {
      await onAdd(adding);
      setAdding("");
    } catch {}
  };
  const save = async () => {
    if (!editing) return;
    try {
      await onEdit(editing.id, editing.text);
      setEditing(null);
    } catch {}
  };
  const remove = async (s: Snippet) => {
    if (window.confirm(`Remove "${s.text.slice(0, 60)}"?`)) await onRemove(s.id).catch(() => {});
  };

  return (
    <div className="snip-panel" role="dialog" aria-label="Saved messages">
      <div className="find-bar">
        <h2 className="pins-title">Saved messages</h2>
        <button aria-label="Close saved messages" onClick={onClose}>✕</button>
      </div>
      <div className="search-results">
        {error && <div className="error" role="alert">{error}</div>}
        <label className="snip-opt">
          <input type="checkbox" checked={direct} onChange={(e) => onDirect(e.target.checked)} />
          Send on tap (this device). Off: a tap fills the message box.
        </label>
        <form className="snip-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <textarea rows={2} value={adding} placeholder="New saved message" aria-label="New saved message" onChange={(e) => setAdding(e.target.value)} />
          <button type="submit" className="primary" disabled={!adding.trim()}>Add</button>
        </form>
        {list.length === 0 && <div className="notice">No saved messages.</div>}
        {list.map((s) =>
          editing?.id === s.id ? (
            <form className="card snip-edit" key={s.id} onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <textarea rows={3} autoFocus value={editing.text} aria-label="Edit saved message" onChange={(e) => setEditing({ id: s.id, text: e.target.value })} />
              <div className="snip-actions">
                <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="primary" disabled={!editing.text.trim()}>Save</button>
              </div>
            </form>
          ) : (
            <div className="card snip-row" key={s.id}>
              <span className="snip-text">{s.text}</span>
              <button aria-label={`Edit "${s.text.slice(0, 40)}"`} onClick={() => setEditing({ id: s.id, text: s.text })}>Edit</button>
              <button className="danger" aria-label={`Remove "${s.text.slice(0, 40)}"`} onClick={() => void remove(s)}>Remove</button>
            </div>
          ),
        )}
      </div>
    </div>
  );
}
