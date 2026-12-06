// Pane list for the dashboard, with a busy/idle heuristic from output changes.

import { agentOf } from "./agents.ts";
import { outputWatch } from "./busy.ts";
import { collabLinks } from "./collab.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget, resolveOmpTargets } from "./detect.ts";
import { contextOfFile } from "./pane-context.ts";
import { claudeLineParser } from "./claude-transcript.ts";
import { claudePaneLog, directPaneTotals, ompPaneTotals } from "./pane-totals.ts";
import { paneMutes } from "./pane-mutes.ts";
import { paneNames } from "./pane-names.ts";
import { paneWatches } from "./pane-watches.ts";
import { panePins, paneKey } from "./pane-pins.ts";
import { lastReply } from "./last-reply.ts";
import { lastPromptCached, sessionFileCached } from "./prompts.ts";
import { agentBusy, paneStatus, runningSince } from "./pane-status.ts";
import { capturePane, listPanes, type PaneInfo } from "./tmux.ts";

const claudeReply = (log: { file: string; id: string } | null): string | null => (log ? lastReply(log.file, claudeLineParser(log.id)) : null);

export async function paneSnapshot() {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const now = Date.now();
  const out = [];
  for (const p of panes) {
    const target = targets.get(p.paneId);
    const captured = stripComposer(target ? await captureTarget(target, 30) : await capturePane(p.paneId, 30));
    const { busy: screenBusy, lastChange } = outputWatch.note(p.paneId, captured, now);
    // collabLinks is only written by triggerCollab: scanning scrollback here
    // would resurrect a link that /collab stop already revoked.
    const agent = target ? "omp" : agentOf(p.command);
    const lastPrompt = target ? lastPromptCached(p, target) : null;
    const file = target ? sessionFileCached(p.paneId) : null;
    const claudeLog = claudePaneLog(p, agent, now);
    const busy = agentBusy(agent, screenBusy, file);
    const preview = captured.split("\n").filter((l) => l.trim().length > 0).slice(-6).join("\n");
    out.push({
      paneId: p.paneId,
      target: p.target,
      session: p.session,
      windowName: p.windowName,
      command: p.command,
      cwd: p.cwd,
      focused: p.focused,
      name: paneNames().nameOf(paneKey(p)),
      pinnedAt: panePins().pinnedAt(paneKey(p)),
      mutedUntil: paneMutes().mutedUntil(p.paneId),
      watching: paneWatches().mutedUntil(p.paneId) !== null,
      isOmp: target !== undefined,
      agent,
      nested: target?.kind === "nested",
      busy,
      status: paneStatus(agent, captured, busy, file),
      lastChange,
      runStart: runningSince(agent, file, busy),
      lastPrompt,
      lastReply: file ? lastReply(file) : claudeReply(claudeLog),
      totals: target ? ompPaneTotals(file) : directPaneTotals(p, agent),
      context: file ? contextOfFile(file, "omp", now) : claudeLog ? contextOfFile(claudeLog.file, "claude", now) : null,
      preview,
      collabLink: collabLinks.get(p.paneId) ?? null,
    });
  }
  return out;
}
