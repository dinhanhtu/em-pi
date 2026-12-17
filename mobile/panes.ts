// One way to reach a pane, whatever runs it: tmux when it is installed, otherwise the in-process pty backend (pty.ts).
// Everything that lists, reads, types into or closes a pane goes through here. The choice is made once, on first use, so
// no pane ever changes backend under a running dashboard. EM_PI_PANES=pty|tmux forces one.
//
// The pty backend keeps its panes inside this process: they stop when the dashboard restarts, cannot be attached to from a
// desktop terminal, and have no server-side scrollback view or browser terminal — those ask for tmux.
//
// rex (rex.ts) joins as an extra source beside either: a live rex server's blocks read as panes with ids "rx:<short>",
// dispatched per pane id, never per backend choice. A host without rex running simply has no rx: panes.

import { tmuxStatus } from "./tmux-check.ts";
import * as pty from "./pty.ts";
import * as rex from "./rex.ts";
import { rexCursorOf } from "./rex-cursor.ts";
import * as tmux from "./tmux.ts";
import type { PaneInfo } from "./tmux.ts";

export type { PaneInfo };

export type Backend = "tmux" | "pty";
let chosen: Backend | null = null;

export function backend(): Backend {
  if (chosen) return chosen;
  const forced = process.env.EM_PI_PANES;
  chosen = forced === "pty" || forced === "tmux" ? forced : tmuxStatus().available ? "tmux" : "pty";
  return chosen;
}

/** Test hook: forget the backend chosen for this process. */
export function resetBackend(): void {
  chosen = null;
}

export const listPanes = async (): Promise<PaneInfo[]> => [
  ...(backend() === "tmux" ? await tmux.listPanes() : await pty.ptyPanes()),
  ...(await rex.rexPanes()),
];

export async function capturePane(paneId: string, lines = 30, color = false): Promise<string> {
  if (rex.isRex(paneId)) return rex.rexCapture(paneId, lines, color);
  if (backend() === "tmux") return tmux.capturePane(paneId, lines, color);
  return (await pty.ptyCapture(paneId, lines)) ?? "";
}

/** Position of the cursor on the visible screen, which tells a draft from a suggestion in an agent's input box. */
export async function cursorOf(paneId: string): Promise<{ x: number; y: number } | null> {
  if (rex.isRex(paneId)) return rexCursorOf(paneId);
  if (backend() === "tmux") return tmux.cursorOf(paneId);
  const pane = (await pty.ptyPanes()).find((p) => p.paneId === paneId);
  return pane ? pane.cursor : null;
}

/** The pane's scrollback view: only tmux keeps one, so the pty backend reports none and the phone hides those buttons. */
// rex keeps scrollback but no copy-mode view, so it reads as "none" like the pty backend.
export const scrollState = (paneId: string): Promise<{ scrolled: boolean; canTop: boolean } | null> =>
  backend() === "tmux" && !rex.isRex(paneId) ? tmux.scrollState(paneId) : Promise.resolve(null);
export const scrollToTop = (paneId: string): Promise<boolean> =>
  backend() === "tmux" && !rex.isRex(paneId) ? tmux.scrollToTop(paneId) : Promise.resolve(false);
export const leaveScrollback = (paneId: string): Promise<boolean> =>
  backend() === "tmux" && !rex.isRex(paneId) ? tmux.leaveScrollback(paneId) : Promise.resolve(false);

export async function clearHistory(paneId: string): Promise<void> {
  if (rex.isRex(paneId)) return rex.rexClear(paneId);
  if (backend() === "tmux") return tmux.clearHistory(paneId);
  pty.ptyClear(paneId);
}

export async function sendKey(paneId: string, key: string): Promise<void> {
  if (rex.isRex(paneId)) return rex.rexSendKey(paneId, key);
  if (backend() === "tmux") return tmux.sendKey(paneId, key);
  pty.ptyKey(paneId, key);
}

export async function sendText(paneId: string, text: string): Promise<void> {
  if (rex.isRex(paneId)) return rex.rexSendText(paneId, text);
  if (backend() === "tmux") return tmux.sendText(paneId, text);
  pty.ptyWrite(paneId, text);
}

export async function sendLiteralLine(paneId: string, text: string): Promise<void> {
  if (rex.isRex(paneId)) return rex.rexSendLiteralLine(paneId, text);
  if (backend() === "tmux") return tmux.sendLiteralLine(paneId, text);
  pty.ptyLiteralLine(paneId, text);
}

/** Stops what runs in the pane. Under tmux the pane goes with its process; here it is the pty child and its descendants. */
export const stopPane = (paneId: string): Promise<boolean> =>
  rex.isRex(paneId) ? rex.rexStop(paneId) : backend() === "tmux" ? Promise.resolve(false) : pty.closePane(paneId);

/** Removes the pane itself, agent or not: stopPane leaves a tmux pane standing, because closing an agent keeps its shell. */
export const removePane = (paneId: string): Promise<boolean> =>
  rex.isRex(paneId) ? rex.rexStop(paneId) : backend() === "tmux" ? tmux.killPane(paneId) : pty.closePane(paneId);

/** The process to stop for an agent pane: the pty backend knows it; under tmux the agent is found from the pane's tty. */
export const jobOf = (paneId: string): Promise<pty.PtyJob | null> => (backend() === "pty" ? pty.jobOf(paneId) : Promise.resolve(null));
export const stopJob = (pid: number): Promise<boolean> => (backend() === "pty" ? pty.stopJob(pid) : Promise.resolve(false));

/** Close, then run the same command again in the same place, under the same pane id. tmux handles its own restart path. */
export const respawnPane = (paneId: string): Promise<boolean> => (backend() === "tmux" ? Promise.resolve(false) : pty.restartPane(paneId));

/** A new pane running a login shell in `dir`: the pty backend's `tmux new-session -d`. Null when it could not start. */
export const spawnShell = (dir: string, name: string): string | null =>
  backend() === "tmux" ? null : pty.spawnPane(dir, [process.env.SHELL || "bash", "-l"], name);

export const extractCollabLink = tmux.extractCollabLink;