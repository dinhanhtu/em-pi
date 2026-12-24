// Read and drive one agent pane. Direct panes go through tmux; an omp nested
// in an nvim :terminal goes through nvim's RPC socket (see detect.ts).

import { agentOf, isAllowedKey, keyBytes, launchHost } from "./agents.ts";
import { outputWatch } from "./busy.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget, resolveOmpTargets, type OmpTarget } from "./detect.ts";
import { paneMutes } from "./pane-mutes.ts";
import { paneNames } from "./pane-names.ts";
import { paneKey, panePins } from "./pane-pins.ts";
import { paneWatches } from "./pane-watches.ts";
import { agentBusy, lastActivity, paneStatus, runningSince } from "./pane-status.ts";
import { lastPromptCached, sessionFileCached } from "./prompts.ts";
import { projectCwd, projectName } from "./pane-session.ts";
import { sendToChannel } from "./nvim.ts";
import { backend, capturePane, listPanes, sendKey, sendText as typeInto, type PaneInfo } from "./panes.ts";
import { typeLine } from "./send-line.ts";

export type Failure = { ok: false; error: string; status: number };
export interface Resolved {
  paneId: string;
  pane: PaneInfo;
  agent: string | null;
  target: OmpTarget | undefined;
}

export async function resolve(paneId: string): Promise<Resolved | Failure> {
  const panes = await listPanes();
  const pane = panes.find((p) => p.paneId === paneId);
  if (!pane) return { ok: false, error: "Pane no longer exists.", status: 404 };
  const target = (await resolveOmpTargets(panes)).get(paneId);
  return { paneId, pane, target, agent: target ? "omp" : agentOf(pane.command) };
}

const isFailure = (r: Resolved | Failure): r is Failure => "ok" in r;
const notAgent: Failure = { ok: false, error: "This pane is not running an agent.", status: 403 };

export async function getScreen(paneId: string, lines: number, color = false) {
  const r = await resolve(paneId);
  if (isFailure(r)) return r;
  const n = Math.min(Math.max(Math.trunc(lines) || 60, 1), 200);
  const text = r.target ? await captureTarget(r.target, n, color) : await capturePane(paneId, n, color);
  const project = projectName(await projectCwd(r.pane, r.target));
  // The same look at the pane as the list takes (plain, last 20 lines, no input box), so both call it busy alike.
  const watched = stripComposer(r.target ? await captureTarget(r.target, 20) : await capturePane(paneId, 20));
  const { busy } = outputWatch.note(paneId, watched, Date.now());
  if (r.target) lastPromptCached(r.pane, r.target); // starts the lookup of the session log, which tells whether an ask form is open
  const file = r.target ? sessionFileCached(paneId) : null;
  const working = r.agent !== null && agentBusy(r.agent, busy, file, watched);
  return { ok: true as const, lines: text, interactive: r.agent !== null, agent: r.agent, busy: working, agentStatus: paneStatus(r.agent, watched, working, file), since: lastActivity(r.agent, file, outputWatch.changedAt(paneId)), runStart: runningSince(r.agent, file, working), launch: r.agent ? null : launchHost(r.pane.command), project, name: paneNames().nameOf(paneKey(r.pane)), label: r.pane.target, pinnedAt: panePins().pinnedAt(paneKey(r.pane)), mutedUntil: paneMutes().mutedUntil(paneId), watching: paneWatches().mutedUntil(paneId) !== null };
}

// A pane in this process has no browser terminal, so a shell pane is typed into through these two calls instead: the
// bytes go to the shell exactly as a terminal would send them. Under tmux the web terminal is the way, as before.
// A rex block has no browser terminal either, so its shell is typed into the same way.
const typable = (r: Resolved): boolean =>
  r.agent !== null || ((backend() === "pty" || r.pane.paneId.startsWith("rx:")) && launchHost(r.pane.command) === "shell");

export async function sendText(paneId: string, text: string): Promise<{ ok: true } | Failure> {
  const r = await resolve(paneId);
  if (isFailure(r)) return r;
  if (!typable(r)) return notAgent;
  if (r.target?.kind === "nested") {
    const target = r.target;
    const { socket, channel } = target;
    const bytes = { "C-u": "\x15", Enter: "\r" };
    let ok = true;
    const send = async (b: string) => void (ok = (await sendToChannel(socket, channel, b)) && ok);
    const screen = () => captureTarget(target, 20);
    await typeLine({ key: (k) => send(bytes[k]), text: send, screen }, text);
    return ok ? { ok: true } : { ok: false, error: "Delivery to nvim terminal failed.", status: 502 };
  }
  await typeLine({ key: (k) => sendKey(paneId, k), text: (t) => typeInto(paneId, t), screen: () => capturePane(paneId, 20) }, text);
  return { ok: true };
}

export async function sendNamedKey(paneId: string, key: string): Promise<{ ok: true } | Failure> {
  if (!isAllowedKey(key)) return { ok: false, error: "Key not allowed.", status: 400 };
  const r = await resolve(paneId);
  if (isFailure(r)) return r;
  if (!typable(r)) return notAgent;
  if (r.target?.kind === "nested") {
    const ok = await sendToChannel(r.target.socket, r.target.channel, keyBytes(key)!);
    return ok ? { ok: true } : { ok: false, error: "Delivery to nvim terminal failed.", status: 502 };
  }
  await sendKey(paneId, key);
  return { ok: true };
}
