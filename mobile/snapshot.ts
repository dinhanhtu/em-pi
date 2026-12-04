// Pane list for the dashboard, with a busy/idle heuristic from output changes.

import { agentOf } from "./agents.ts";
import { outputWatch } from "./busy.ts";
import { collabLinks } from "./collab.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget, resolveOmpTargets } from "./detect.ts";
import { directPaneTotals, ompPaneTotals } from "./pane-totals.ts";
import { APPROVAL_AGENTS, parseApproval } from "./approval.ts";
import { panePins, paneKey } from "./pane-pins.ts";
import { hasPendingAsk } from "./pending-ask.ts";
import { lastPromptCached, sessionFileCached } from "./prompts.ts";
import { inferStatus } from "./status.ts";
import { capturePane, listPanes } from "./tmux.ts";

export async function paneSnapshot() {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const now = Date.now();
  const out = [];
  for (const p of panes) {
    const target = targets.get(p.paneId);
    const captured = stripComposer(target ? await captureTarget(target, 30) : await capturePane(p.paneId, 30));
    const { busy, lastChange } = outputWatch.note(p.paneId, captured, now);
    // collabLinks is only written by triggerCollab: scanning scrollback here
    // would resurrect a link that /collab stop already revoked.
    const agent = target ? "omp" : agentOf(p.command);
    const lastPrompt = target ? lastPromptCached(p, target) : null;
    const file = target ? sessionFileCached(p.paneId) : null;
    const asking = (file !== null && hasPendingAsk(file)) || (agent !== null && APPROVAL_AGENTS.has(agent) && parseApproval(captured) !== null);
    const preview = captured.split("\n").filter((l) => l.trim().length > 0).slice(-6).join("\n");
    out.push({
      paneId: p.paneId,
      target: p.target,
      session: p.session,
      windowName: p.windowName,
      command: p.command,
      cwd: p.cwd,
      focused: p.focused,
      pinnedAt: panePins().pinnedAt(paneKey(p)),
      isOmp: target !== undefined,
      agent,
      nested: target?.kind === "nested",
      busy,
      status: agent ? inferStatus(captured, busy, asking) : "idle",
      lastChange,
      lastPrompt,
      totals: target ? ompPaneTotals(file) : directPaneTotals(p, agent),
      preview,
      collabLink: collabLinks.get(p.paneId) ?? null,
    });
  }
  return out;
}
