// The floor the model has to beat: the product's own rules, with no learning. `tell` where it reads, the only pane asking for
// an answer, the best-matching route for a read-only question, and "ask" for the rest.

import type { Case } from "../data/case.ts";
import { ANSWER, labelTell } from "../data/label.ts";
import { focusPane } from "../steward/prompt.ts";
import { retrieve, type Index } from "../steward/retrieve.ts";
import type { World } from "../steward/decision.ts";

export type Decider = (c: Case, w: World, ix: Index) => Promise<unknown>;

export const rules: Decider = async (c, w, ix) => {
  const told = labelTell(c.message, c.scene);
  if (told) return told.decision;
  const asking = focusPane(c.message, w) ?? (ANSWER.test(c.message) ? w.panes.find((p) => p.status === "attention") : undefined);
  if (asking) return { do: "forward", pane: asking.id, skill: null, skip: 0 };
  const top = retrieve(ix, c.message, 1)[0];
  if (top && top.kind !== "skill" && top.danger === "safe" && top.args.every((a) => a.optional) && !top.id.includes(":")) return { do: "call", tool: top.id, args: {} };
  return { do: "ask", why: w.panes.length > 1 ? "which_pane" : "not_understood" };
};
