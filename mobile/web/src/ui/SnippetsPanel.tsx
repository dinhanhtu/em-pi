import { useState } from "react";
import type { Snippet } from "../types.ts";
import { useAsk } from "./AskBox.tsx";
import { GhostTextarea } from "./GhostTextarea.tsx";

interface Props {
  list: Snippet[];
  project?: string; // the pane's project: a message can be kept for it alone
  direct: boolean;
  error: string | null;
  onDirect: (on: boolean) => void;
  onAdd: (text: string, scoped: boolean) => Promise<void>;
  onEdit: (id: string, text: string, scoped: boolean | undefined) => Promise<void>;
  onMove: (id: string, by: -1 | 1 | "top") => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onClose: () => void;
}

/** Add, change, reorder and remove the saved messages. Each change is saved on the server at once, so every device has the same ones. */
export function SnippetsPanel({ list, project, direct, error, onDirect, onAdd, onEdit, onMove, onRemove, onClose }: Props) {
  const [adding, setAdding] = useState("");
  const { ask, node } = useAsk();
  const [addScoped, setAddScoped] = useState(false);
  const [editing, setEditing] = useState<{ id: string; text: string; scoped: boolean | undefined } | null>(null);

  const add = async () => {
    try {
      await onAdd(adding, addScoped);
      setAdding("");
    } catch {}
  };
  const save = async () => {
    if (!editing) return;
    try {
      await onEdit(editing.id, editing.text, editing.scoped);
      setEditing(null);
    } catch {}
  };
  const remove = async (s: Snippet) => {
    if (await ask(`Remove "${s.text.slice(0, 60)}"?`, "remove the snippet")) await onRemove(s.id).catch(() => {});
  };

  return (
    <div className="snip-panel" role="dialog" aria-label="Saved messages">
      <div className="find-bar">
        <h2 className="pins-title">Saved messages</h2>
        <button aria-label="Close saved messages" onClick={onClose}>✕</button>
      </div>
      <div className="search-results">
        {error && <div className="error" role="alert">{error}</div>}
        <label className="snip-opt" data-track="Saved message option">
          <input type="checkbox" checked={direct} onChange={(e) => onDirect(e.target.checked)} />
          Send on tap (this device). Off: a tap fills the message box.
        </label>
        <form className="snip-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <GhostTextarea rows={2} value={adding} placeholder="New saved message" aria-label="New saved message" onValue={setAdding} />
          {project && (
            <label className="snip-opt" data-track="Saved message option">
              <input type="checkbox" checked={addScoped} onChange={(e) => setAddScoped(e.target.checked)} />
              Only in {project}
            </label>
          )}
          <button type="submit" className="primary" disabled={!adding.trim()}>Add</button>
        </form>
        {list.length === 0 && <div className="notice">No saved messages.</div>}
        {list.map((s, i) =>
          editing?.id === s.id ? (
            <form className="card snip-edit" key={s.id} onSubmit={(e) => { e.preventDefault(); void save(); }}>
              <GhostTextarea rows={3} autoFocus value={editing.text} aria-label="Edit saved message" onValue={(text) => setEditing({ ...editing, text })} />
              {project && (s.project === undefined || s.project === project) && (
                <label className="snip-opt" data-track="Saved message option">
                  <input type="checkbox" checked={editing.scoped} onChange={(e) => setEditing({ ...editing, scoped: e.target.checked })} />
                  Only in {project}
                </label>
              )}
              <div className="snip-actions">
                <button type="button" onClick={() => setEditing(null)}>Cancel</button>
                <button type="submit" className="primary" disabled={!editing.text.trim()}>Save</button>
              </div>
            </form>
          ) : (
            <div className="card snip-row" key={s.id}>
              <span className="snip-text">{s.text}{s.project && <small className="snip-scope">only in {s.project}</small>}</span>
              <button data-track="Saved message to top" aria-label={`Move "${s.text.slice(0, 40)}" to the top`} disabled={i === 0} onClick={() => void onMove(s.id, "top").catch(() => {})}>⤒</button>
              <button data-track="Saved message up" aria-label={`Move "${s.text.slice(0, 40)}" up`} disabled={i === 0} onClick={() => void onMove(s.id, -1).catch(() => {})}>↑</button>
              <button data-track="Saved message down" aria-label={`Move "${s.text.slice(0, 40)}" down`} disabled={i === list.length - 1} onClick={() => void onMove(s.id, 1).catch(() => {})}>↓</button>
              <button data-track="Saved message edit" aria-label={`Edit "${s.text.slice(0, 40)}"`} onClick={() => setEditing({ id: s.id, text: s.text, scoped: s.project === undefined ? (project ? false : undefined) : s.project === project ? true : undefined })}>Edit</button>
              <button className="danger" data-track="Saved message remove" aria-label={`Remove "${s.text.slice(0, 40)}"`} onClick={() => void remove(s)}>Remove</button>
            </div>
          ),
        )}
      </div>
      {node}
    </div>
  );
}
