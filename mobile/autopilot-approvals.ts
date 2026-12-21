// Permission dialogs ("Allow tool: bash", "Do you want to proceed?") in agent panes. Like an ask form they wait for a person
// first: only after the wait time does autopilot press Yes (autopilot-approval-rules.ts), logging it. A dialog it will not
// answer is logged once as left for you, and again when it is gone (you answered it, or the agent moved on).

import { APPROVAL_AGENTS, approvalKeys } from "./approval.ts";
import { approvalOf, DEEP_LINES } from "./approval-deep.ts";
import { decideApproval } from "./autopilot-approval-rules.ts";
import { skipsProject } from "./autopilot-rules.ts";
import type { AutopilotWatch } from "./autopilot-watch.ts";
import { look, press } from "./pane-press.ts";
import { resolve } from "./screen.ts";
import { paneSnapshot } from "./snapshot.ts";

const LINES = 60;

export function paneApprovals(): (w: AutopilotWatch) => Promise<void> {
  return async (w) => {
    const open = new Set<string>();
    // The snapshot already says which panes are asking, so only those are read again.
    for (const pane of await paneSnapshot()) {
      if (pane.status !== "attention" || !APPROVAL_AGENTS.has(pane.agent ?? "")) continue;
      const r = await resolve(pane.paneId);
      if ("ok" in r) continue;
      const approval = await approvalOf(await look(r, LINES), () => look(r, DEEP_LINES));
      if (!approval) continue;
      const key = `a:${pane.paneId}:${approval.id}`;
      open.add(key);
      if (!w.due(key) || !w.fresh(key)) continue;
      const title = `${approval.question} ${approval.detail.split("\n")[0] ?? ""}`.trim();
      const entry = { source: "pane" as const, id: pane.paneId, title };
      if (skipsProject(w.settings, pane.cwd)) {
        w.leave(key, { ...entry, why: "you told autopilot to leave this project to you" });
        continue;
      }
      const d = decideApproval(approval, w.settings);
      if (d.kind === "leave") {
        w.leave(key, { ...entry, why: d.why });
        continue;
      }
      // The dialog may have been answered while the wait ran out; press only on the one that was judged.
      const now = await approvalOf(await look(r, LINES), () => look(r, DEEP_LINES));
      if (now?.id !== approval.id) continue;
      const keys = approvalKeys(approval, d.index);
      const ok = keys !== null && (await press(r, keys));
      if (ok) w.note({ ...entry, action: "answered", answer: d.label, why: d.why });
      else w.leave(key, { ...entry, why: "could not answer it from here; it is still waiting for you" });
    }
    w.settle("a:", open);
  };
}
