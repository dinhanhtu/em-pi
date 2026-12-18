import { useState } from "react";
import { usePoll } from "../hooks.ts";
import type { Pane } from "../types.ts";
import { GhostInput } from "./GhostInput.tsx";
import { fromLists } from "./ghostList.ts";

const MAX_NAME = 40; // the server refuses anything longer (mobile/pane-names.ts)

/**
 * The pane's name, typed into the page. window.prompt is missing in headless browsers and silent in the Android
 * app's WebView (no onJsPrompt), where *Name* and *Rename* did nothing at all.
 */
export function PaneName({ name, onSave, onClose }: { name: string; onSave: (next: string) => Promise<unknown>; onClose?: () => void }) {
  const [on, setOn] = useState(false);
  const close = () => { setOn(false); onClose?.(); };
  const [draft, setDraft] = useState(name);
  // The names the other panes carry: asked only while the box is open.
  const panes = usePoll<Pane[]>(on ? "/api/panes" : null).data;
  if (!on) {
    return (
      <button data-track="Name a pane" onClick={() => { setDraft(name); setOn(true); }}>
        {name ? "Rename" : "Name"}
      </button>
    );
  }
  const save = async () => {
    const next = draft.trim();
    if (next === name) { close(); return; }
    if ((await onSave(next)) !== undefined) close(); // the caller reports a failure and resolves undefined
  };
  return (
    <form className="row name-box" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <GhostInput
        className="field"
        type="text"
        maxLength={MAX_NAME}
        autoFocus
        value={draft}
        placeholder={name ? "Empty clears the name" : "No name yet"}
        aria-label="Name for this pane"
        onValue={setDraft}
        source={(line, signal) => fromLists([(panes ?? []).flatMap((p) => (p.name && p.name !== name ? [p.name] : []))])(line, signal)}
      />
      <button type="submit" className="primary" data-track="Save the pane name" disabled={draft.trim() === name}>Save</button>
      <button type="button" data-track="Close the pane name box" onClick={close}>Cancel</button>
    </form>
  );
}
