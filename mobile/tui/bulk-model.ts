// One model for every pane the Panes list shows, as the phone's "Model · N" chip does: moving panes off a spent plan was the same
// pick typed into one pane after another. The server types `/model <name>` into each omp or Claude Code pane (POST /api/panes/model)
// and answers per pane; a pane that is working is left alone (409), so nothing waits here.

import { paneTitle } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { modelAgent, type ModelBox } from "./model.ts";

export const BULK_MODEL_PATH = "/api/panes/model";

type Result = { paneId: string; ok: true } | { paneId: string; ok: false; error: string; status: number };

/** The listed panes the server can switch; the shell and agy panes in the list are not counted. */
export const bulkTargets = (listed: Pane[]): Pane[] => listed.filter((p) => modelAgent(p.agent));

/** The model box plus how many panes it will change, so the prompt can say. */
export interface BulkBox extends ModelBox {
  count: number;
}

export const bulkPrompt = (b: BulkBox): string =>
  `${b.note ?? `Model for ${b.count} ${b.count === 1 ? "pane" : "panes"} (typed as /model; a working pane is left alone)`} \u203a ${b.text}`;

/** The phone's sentence: how many changed, how many were working, then each refusal by pane. */
export function bulkSummary(results: Result[], panes: Pane[]): string {
  const changed = results.filter((r) => r.ok).length;
  const busy = results.filter((r) => !r.ok && r.status === 409).length;
  const refused = results.flatMap((r) => {
    if (r.ok || r.status === 409) return [];
    const p = panes.find((x) => x.paneId === r.paneId);
    return [`${p ? paneTitle(p) : r.paneId}: ${r.error}`];
  });
  const parts = [`Model changed on ${changed} of ${results.length} ${results.length === 1 ? "pane" : "panes"}`];
  if (busy > 0) parts.push(`${busy} working, left alone`);
  return [...parts, ...refused].join(" · ");
}

/** Sends the pick to every target and says what happened; a request the server refuses as a whole is thrown. */
export async function changeAll(api: Api, targets: Pane[], model: string): Promise<string> {
  const { results } = await api.post<{ results: Result[] }>(BULK_MODEL_PATH, { model, panes: targets.map((p) => p.paneId) });
  return bulkSummary(results, targets);
}
