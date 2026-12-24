// A case as the trainer sees it: the exact prompt the steward will be given, and the decision as the only thing to write.

import type { Entry } from "../catalog/entry.ts";
import { buildPrompt } from "../steward/prompt.ts";
import type { Index } from "../steward/retrieve.ts";
import type { Case } from "./case.ts";

export interface Row {
  id: string;
  kind: string;
  prompt: string;
  completion: string;
}

/** The catalog entry a decision depends on, which the prompt must offer for the decision to be learnable. */
export function entryOf(c: Case, byId: Map<string, Entry>): Entry | undefined {
  const d = c.expect;
  if (d.do === "call") return byId.get(d.tool);
  if ((d.do === "forward" || d.do === "start") && d.skill) return byId.get(`skill ${d.skill}`);
  return undefined;
}

/** `training` forces the right entry into the candidates; a dev row gets exactly what retrieval finds, as the live steward would. */
export function toRow(c: Case, catalog: Entry[], ix: Index, training: boolean, byId = new Map(catalog.map((e) => [e.id, e]))): Row {
  const must = training ? entryOf(c, byId) : undefined;
  return { id: c.id, kind: c.expect.do, prompt: buildPrompt(c.message, { ...c.scene, catalog }, ix, must), completion: JSON.stringify(c.expect) };
}

