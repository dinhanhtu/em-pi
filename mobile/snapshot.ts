// Pane list for the dashboard, with a busy/idle heuristic from output changes.

import { agentOf } from "./agents.ts";
import { agyHints, resolveAgyTranscriptForCwd } from "./agy-hints.ts";
import { agyLineParser } from "./agy-transcript.ts";
import { outputWatch } from "./busy.ts";
import { collabLinks } from "./collab.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget, resolveOmpTargets } from "./detect.ts";
import { ghostIn, latestOffer } from "./ghost.ts";
import { agyContextForWorkspace, contextOfFile, transcriptFill } from "./pane-context.ts";
import { claudeLineParser } from "./claude-transcript.ts";
import { paneActivity } from "./pane-activity.ts";
import { paneStarts } from "./pane-uptime.ts";
import { jobsOnScreen } from "./pane-jobs.ts";
import { claudePaneSubs, ompPaneSubs } from "./pane-subagents.ts";
import { lastToolName, toolNow } from "./tool-now.ts";
import { parseLine } from "./transcript.ts";
import { claudePaneLog, directPaneTotals, ompPaneTotals } from "./pane-totals.ts";
import { paneMutes } from "./pane-mutes.ts";
import { paneNames } from "./pane-names.ts";
import { paneWatches } from "./pane-watches.ts";
import { panePins, paneKey } from "./pane-pins.ts";
import { lastReplyParts } from "./last-reply.ts";
import { lastPromptCached, lastPromptFromFile, sessionFileCached } from "./prompts.ts";
import { answersIn, lastAutopilot } from "./autopilot-pane.ts";
import { accountName } from "./pane-account-name.ts";
import { hostName } from "./host-name.ts";
import { sessionIdOf } from "./session-id.ts";
import { sessionTitleCached } from "./session-title.ts";
import { paneGits } from "./pane-git.ts";
import { activeForPane, quotaPace } from "./quota-pace.ts";
import { readQuota } from "./quota.ts";
import { readAlibaba } from "./alibaba-quota.ts";
import { messagesCached, toolCallsCached } from "./pane-tool-calls.ts";
import { sessionStartCached } from "./pane-session-start.ts";
import { agentBusy, paneStatus, runningSince } from "./pane-status.ts";
import { capturePane, cursorOf, listPanes, type PaneInfo } from "./panes.ts";
import { isRex } from "./rex.ts";
import { mapLimit, singleFlight } from "./single-flight.ts";
import { withoutNoteWords } from "./web/src/replyMode.ts";

const READ_AT_ONCE = 4;

const claudeReplyParts = (log: { file: string; id: string } | null) => (log ? lastReplyParts(log.file, claudeLineParser(log.id)) : null);
const agyReplyParts = (ref: { file: string; sessionId: string } | null) =>
  ref ? lastReplyParts(ref.file, agyLineParser(ref.sessionId), '"PLANNER_RESPONSE"') : null;

const ghosts = new Map<string, { key: string; value: string | null }>();

/**
 * The next message an idle omp or Claude Code pane suggests in its input box (ghost.ts), found again only when its screen or
 * cursor has changed: reading the visible rows and omp's offer table for every pane on every poll would cost more than it shows.
 */
async function paneGhost(pane: PaneInfo, agent: string | null, nested: boolean, file: string | null, busy: boolean, lastChange: number): Promise<string | null> {
  if (busy || nested || (agent !== "omp" && agent !== "claude")) return null;
  const key = `${lastChange}:${pane.cursor.x},${pane.cursor.y}:${file ?? ""}`; // the session log is found a moment after the pane first appears
  const hit = ghosts.get(pane.paneId);
  if (hit?.key === key) return hit.value;
  // rex's pane list carries no cursor (0,0), which would read every suggestion as a draft; its cursor takes a call of its own.
  const cursor = isRex(pane.paneId) ? await cursorOf(pane.paneId) : pane.cursor;
  const value = cursor && ghostIn(agent, await capturePane(pane.paneId, 0), cursor, agent === "omp" && file ? latestOffer(file) : null);
  ghosts.set(pane.paneId, { key, value });
  return value;
}

async function buildSnapshot() {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const now = Date.now();
  const seen = new Set(panes.map((p) => p.paneId));
  for (const id of ghosts.keys()) if (!seen.has(id)) ghosts.delete(id);
  agyHints.prune(seen);
  paneActivity().keepOnly(seen);
  paneGits().keepOnly(new Set(panes.map((p) => p.cwd)));
  await paneStarts().refresh(panes.map((p) => p.pid), now);
  // Each pane's screen is read through a process of its own, so a list of 25 panes took as long as 25 reads one after another;
  // a few at a time keeps the order and the child count bounded (see single-flight.ts).
  const result = await mapLimit(panes, READ_AT_ONCE, async (p) => {
    const target = targets.get(p.paneId);
    const captured = stripComposer(target ? await captureTarget(target, 30) : await capturePane(p.paneId, 30));
    const { busy: screenBusy, lastChange } = outputWatch.note(p.paneId, captured, now);
    // collabLinks is only written by triggerCollab: scanning scrollback here
    // would resurrect a link that /collab stop already revoked.
    const agent = target ? "omp" : agentOf(p.command);
    const file = target ? sessionFileCached(p.paneId) : null;
    const claudeLog = claudePaneLog(p, agent, now);
    const busy = agentBusy(agent, screenBusy, file, captured);
    const preview = captured.split("\n").filter((l) => l.trim().length > 0).slice(-6).join("\n");
    const agyRef = agent === "agy" ? resolveAgyTranscriptForCwd(p.cwd) : null;
    const lastPrompt = target
      ? lastPromptCached(p, target)
      : claudeLog
        ? lastPromptFromFile(claudeLog.file, claudeLineParser(claudeLog.id), '"type":"user"')
        : agyRef
          ? lastPromptFromFile(agyRef.file, agyLineParser(agyRef.sessionId), '"USER_INPUT"')
          : null;
    const reply = file ? lastReplyParts(file) : claudeLog ? claudeReplyParts(claudeLog) : agyReplyParts(agyRef);
    const agyHint = agent === "agy" ? agyHints.getOrQueue(p.paneId, p.cwd, busy, agyRef) : null;
    const status = paneStatus(agent, captured, busy, file);
    if (agent) paneActivity().note(p.paneId, status, now);
    const tool = busy
      ? file
        ? toolNow(file, parseLine)
        : claudeLog
          ? toolNow(claudeLog.file, claudeLineParser(claudeLog.id))
          : agyRef
            ? toolNow(agyRef.file, agyLineParser(agyRef.sessionId))
            : null
      : null;
    const lastTool = file ? lastToolName(file, parseLine) : claudeLog ? lastToolName(claudeLog.file, claudeLineParser(claudeLog.id)) : null;
    return {
      paneId: p.paneId,
      target: p.target,
      session: p.session,
      host: hostName,
      account: agent ? accountName(agent, p.paneId, file) : null,
      windowName: p.windowName,
      command: p.command,
      cwd: p.cwd,
      git: paneGits().of(p.cwd, now),
      startedAt: paneStarts().of(p.pid),
      focused: p.focused,
      name: paneNames().nameOf(paneKey(p)),
      pinnedAt: panePins().pinnedAt(paneKey(p)),
      mutedUntil: paneMutes().mutedUntil(p.paneId),
      watching: paneWatches().mutedUntil(p.paneId) !== null,
      isOmp: target !== undefined,
      agent,
      nested: target?.kind === "nested",
      busy,
      status,
      activity: agent ? paneActivity().of(p.paneId, now) : [],
      tool,
      lastTool,
      jobs: agent === "omp" ? jobsOnScreen(captured) : [],
      subs: file ? ompPaneSubs(file, now) : claudeLog ? claudePaneSubs(claudeLog, now) : [],
      lastChange,
      runStart: runningSince(agent, file, busy),
      lastPrompt,
      sessionTitle: sessionTitleCached(file),
      sessionId: sessionIdOf(file ?? claudeLog?.file ?? null),
      messages: file ? messagesCached(file, "omp") : claudeLog ? messagesCached(claudeLog.file, "claude") : null,
      toolCalls: file ? toolCallsCached(file, "omp") : claudeLog ? toolCallsCached(claudeLog.file, "claude") : toolCallsCached(agyRef?.file ?? null, "agy"),
      sessionStart: sessionStartCached(file ?? claudeLog?.file ?? agyRef?.file ?? null),
      autopilot: lastAutopilot(p.paneId, now),
      autopilotIn: answersIn(p.paneId),
      lastReply: reply?.plain ?? null,
      lastReplyMd: reply?.md ?? null,
      lastReplyImages: reply?.images ?? [],
      totals: target ? ompPaneTotals(file) : directPaneTotals(p, agent),
      ghost: withoutNoteWords((agyHint ? agyHint.ghost : await paneGhost(p, agent, target?.kind === "nested", file, busy, lastChange)) ?? "") || null,
      recap: agyHint && !busy ? agyHint.recap : null,
      context: file
        ? contextOfFile(file, "omp", now)
        : claudeLog
          ? contextOfFile(claudeLog.file, "claude", now)
          : agent === "agy"
            ? (agyContextForWorkspace(p.cwd, now) ?? transcriptFill(p.cwd))
            : null,
      preview,
      collabLink: collabLinks.get(p.paneId) ?? null,
    };
  });
  const baseQuota = readQuota();
  const alibaba = readAlibaba()?.provider ?? null;
  const knownProviders = alibaba ? [...baseQuota.providers, alibaba] : baseQuota.providers;
  quotaPace().record(
    result.map((p) => ({
      paneId: p.paneId,
      label: p.name || p.windowName || p.cwd.split("/").filter(Boolean).pop() || p.target,
      agent: p.agent,
      provider: p.context?.provider ?? null,
      active: activeForPane(p.agent, p.paneId),
      busy: p.busy,
      cost: p.totals?.cost ?? null,
      tokens: p.totals?.tokens ?? 0,
      input: p.totals?.input,
      output: p.totals?.output,
    })),
    now,
    knownProviders,
  );
  return result;
}

/** Every poller and monitor asks for the whole list; one run at a time serves them all. */
export const paneSnapshot = singleFlight(buildSnapshot);
