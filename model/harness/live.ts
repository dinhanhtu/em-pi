// Reading the live collection back as harness cases (INT-010): a row of model/data/live.jsonl,
// written by mobile/router-collect.ts, is already a replay case — the ids in `shown` are what the
// grammar offered, `text` is the message, and the human's `accepted` (or the proposal, for an
// unanswered row) is the label. The row type is restated here because model/ must not import mobile/.

import type { Case } from "../data/case.ts";
import type { Decision } from "../steward/decision.ts";

export interface LiveRow {
  ts: number;
  port: number;
  text: string;
  shown: { panes: string[]; projects: string[]; docs: string[]; entries: string[] };
  proposed: Record<string, unknown> | null;
  accepted: Record<string, unknown> | null;
  edited: boolean;
  off?: string;
}

/** The scene a replay needs is the id list the row kept; prompts and status no longer decide anything once the label exists. */
export const liveCase = (r: LiveRow, i = 0): Case => ({
  id: `live-${r.ts}-${i}`,
  message: r.text,
  scene: {
    panes: r.shown.panes.map((id) => ({ id, project: "", agent: "omp" as const, status: "idle" as const, prompt: "" })),
    projects: r.shown.projects,
    docs: r.shown.docs,
  },
  expect: ((r.accepted ?? r.proposed) ?? { do: "ask", why: "not_understood" }) as Decision,
  source: "template",
});
