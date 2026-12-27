// Answering a gate by keys: what Space and Enter do, and the answer to send, using the phone's own validity rules.

import { selectionValid, textValid } from "../web/src/gateLogic.ts";
import type { GateItem } from "../web/src/types.ts";
import type { GateGit } from "./gate-git.ts";

export interface Form {
  gate: GateItem;
  cursor: number;
  picked: Set<string>;
  typed: string;
  git: GateGit | null; // an approve gate's project, read when the form opens
}

export const openForm = (gate: GateItem): Form => ({ gate, cursor: 0, picked: new Set(), typed: "", git: null });

/** Space: toggles the option under the cursor (a single choice keeps only that one). */
export function toggle(f: Form): void {
  const id = f.gate.options[f.cursor]?.id;
  if (!id) return;
  if (f.picked.has(id)) f.picked.delete(id);
  else {
    if (!f.gate.multi) f.picked.clear();
    f.picked.add(id);
  }
}

/** Enter: the body to POST to the gate's answer route, or null while the answer is not valid yet. A single choice sends the option under the cursor if none is ticked. */
export function answerOf(f: Form): { selected: string[] } | { text: string } | null {
  if (f.gate.input === "text") return textValid(f.gate, f.typed) ? { text: f.typed.trim() } : null;
  const picked = new Set(f.picked);
  const under = f.gate.options[f.cursor]?.id;
  if (!picked.size && !f.gate.multi && under) picked.add(under);
  return selectionValid(f.gate, picked) ? { selected: [...picked] } : null;
}
