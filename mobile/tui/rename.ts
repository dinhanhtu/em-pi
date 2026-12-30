// Naming a pane from the text client, as the phone's pane name box does (POST /api/panes/:id/name). Two agents in one
// project look alike in the list, so the name is typed over the pane's current one; an empty name clears it.

import type { Pane } from "../web/src/types.ts";

/** The server refuses anything longer (pane-names.ts MAX_NAME), so typing stops there instead of failing on Enter. */
export const NAME_MAX = 40;

export type Renaming = { id: string; text: string };

/** Starts from the pane's current name, so a small fix is a few backspaces and not the whole name again. */
export const startRename = (p: Pane): Renaming => ({ id: p.paneId, text: p.name ?? "" });

/** One key while typing: the new text, or "save" / "cancel" when the person is done. */
export function renameKey(r: Renaming, k: string): "save" | "cancel" | "typing" {
  if (k === "enter") return "save";
  if (k === "esc") return "cancel";
  if (k === "backspace") r.text = [...r.text].slice(0, -1).join("");
  else if ([...k].length === 1 && k >= " " && [...r.text].length < NAME_MAX) r.text += k;
  return "typing";
}

export const NAME_HINT = "type a name · Enter save · empty clears · Esc cancel";

export const renameToast = (name: string, p: Pane): string => (name.trim() === "" ? `Cleared the name of ${p.name ?? p.paneId}.` : `Named it ${name.trim()}.`);
