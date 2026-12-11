import { useState } from "react";

const MAX_NAME = 40; // the server refuses anything longer (mobile/pane-names.ts)

/**
 * The pane's name, typed into the page. window.prompt is missing in headless browsers and silent in the Android
 * app's WebView (no onJsPrompt), where *Name* and *Rename* did nothing at all.
 */
export function PaneName({ name, onSave }: { name: string; onSave: (next: string) => Promise<unknown> }) {
  const [on, setOn] = useState(false);
  const [draft, setDraft] = useState(name);
  if (!on) {
    return (
      <button data-track="Name a pane" onClick={() => { setDraft(name); setOn(true); }}>
        {name ? "Rename" : "Name"}
      </button>
    );
  }
  const save = async () => {
    const next = draft.trim();
    if (next === name) { setOn(false); return; }
    if ((await onSave(next)) !== undefined) setOn(false); // the caller reports a failure and resolves undefined
  };
  return (
    <form className="row name-box" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <input
        className="field"
        type="text"
        maxLength={MAX_NAME}
        autoFocus
        value={draft}
        placeholder={name ? "Empty clears the name" : "No name yet"}
        aria-label="Name for this pane"
        onChange={(e) => setDraft(e.target.value)}
      />
      <button type="submit" className="primary" data-track="Save the pane name" disabled={draft.trim() === name}>Save</button>
      <button type="button" data-track="Close the pane name box" onClick={() => setOn(false)}>Cancel</button>
    </form>
  );
}
