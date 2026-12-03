// Pane list for the dashboard, with a busy/idle heuristic from output changes.

import { agentOf } from "./agents.ts";
import { collabLinks } from "./collab.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget, resolveOmpTargets } from "./detect.ts";
import { directPaneTotals, ompPaneTotals } from "./pane-totals.ts";
import { hasPendingAsk } from "./pending-ask.ts";
import { lastPromptCached, sessionFileCached } from "./prompts.ts";
import { inferStatus } from "./status.ts";
import { capturePane, listPanes } from "./tmux.ts";

const lastHash = new Map<string, string>();
const lastChangedAt = new Map<string, number>();

function hashText(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h.toString(36);
}

export async function paneSnapshot() {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const now = Date.now();
  const out = [];
  for (const p of panes) {
    const target = targets.get(p.paneId);
    const captured = stripComposer(target ? await captureTarget(target, 20) : await capturePane(p.paneId, 20));
    const h = hashText(captured);
    if (lastHash.get(p.paneId) !== h) lastChangedAt.set(p.paneId, now);
    lastHash.set(p.paneId, h);
    // collabLinks is only written by triggerCollab: scanning scrollback here
    // would resurrect a link that /collab stop already revoked.
    const busy = now - (lastChangedAt.get(p.paneId) ?? now) < 4000;
    const agent = target ? "omp" : agentOf(p.command);
    const lastPrompt = target ? lastPromptCached(p, target) : null;
    const file = target ? sessionFileCached(p.paneId) : null;
    const asking = file !== null && hasPendingAsk(file);
    const preview = captured.split("\n").filter((l) => l.trim().length > 0).slice(-6).join("\n");
    out.push({
      paneId: p.paneId,
      target: p.target,
      session: p.session,
      windowName: p.windowName,
      command: p.command,
      cwd: p.cwd,
      focused: p.focused,
      isOmp: target !== undefined,
      agent,
      nested: target?.kind === "nested",
      busy,
      status: agent ? inferStatus(captured, busy, asking) : "idle",
      lastChange: lastChangedAt.get(p.paneId) ?? now,
      lastPrompt,
      totals: target ? ompPaneTotals(file) : directPaneTotals(p, agent),
      preview,
      collabLink: collabLinks.get(p.paneId) ?? null,
    });
  }
  return out;
}
