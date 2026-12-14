// Panes that live in this process, for a host with no tmux: each command runs on a real pty (Bun.Terminal) and a headless
// xterm keeps the screen it would show, so listing, reading, typing into and closing a pane behave as they do under tmux.
// What this cannot do: keep a pane across a restart of the dashboard, attach to it from a desktop terminal, or host the
// browser terminal — those are tmux features. panes.ts picks this backend when tmux is absent.

import { keyBytes } from "./agents.ts";
import { childrenOf, foregrounds, jobOf as jobFor, killAll, stopJob } from "./pty-jobs.ts";
export { stopJob } from "./pty-jobs.ts";
export type { Job as PtyJob } from "./pty-jobs.ts";
import { newScreen, type Screen } from "./pty-screen.ts";
import type { PaneInfo } from "./tmux.ts";

const COLS = 200; // wide on purpose: the phone reads rows of text, and a wrapped line reads as two
const ROWS = 50;
const SERVER = `pty:${process.pid}`;
// A pane needs its own session with a controlling terminal, or the shell has no job control and says so on every start.
// setsid -c does that on Linux; elsewhere the pane runs as a plain child and the agent still works, minus job control.
const SETSID = Bun.which("setsid");

interface Live {
  id: string;
  index: number;
  name: string;
  cwd: string;
  argv: string[];
  proc: Bun.Subprocess;
  pty: Bun.Terminal;
  screen: Screen;
}

const live = new Map<string, Live>();
let next = 1;
let nextIndex = 1;

export const ptyServerId = SERVER;
export const ptyPaneCount = (): number => live.size;

/** Starts `argv` on a pty of its own in `cwd`. The pane id is `%N`, the shape tmux uses. Null when the spawn fails. */
export function spawnPane(cwd: string, argv: string[], name: string, id?: string): string | null {
  const paneId = id ?? `%${next++}`;
  const screen = newScreen(COLS, ROWS);
  let pty: Bun.Terminal;
  try {
    pty = new Bun.Terminal({ cols: COLS, rows: ROWS, data: (_t, chunk) => screen.write(chunk) });
  } catch {
    screen.dispose();
    return null;
  }
  let proc: Bun.Subprocess;
  try {
    const cmd = SETSID ? [SETSID, "-c", ...argv] : argv; // exec'd in place, so the child's pid is the pane's
    proc = Bun.spawn({ cmd, cwd, env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" }, terminal: pty });
  } catch {
    pty.close();
    screen.dispose();
    return null;
  }
  const entry: Live = { id: paneId, index: nextIndex++, name, cwd, argv, proc, pty, screen };
  live.set(paneId, entry);
  // tmux takes a pane away when its process exits (remain-on-exit off), and so does this.
  proc.exited.then(
    () => {
      if (live.get(paneId) !== entry) return;
      live.delete(paneId);
      try {
        pty.close();
      } catch {
        // already closed with the process
      }
      screen.dispose();
    },
    () => {},
  );
  return paneId;
}

/** The panes, with the command each is running: the deepest live descendant, so `bash` that typed `omp` reports `omp`. */
export async function ptyPanes(): Promise<PaneInfo[]> {
  if (live.size === 0) return [];
  const roots = [...live.values()].map((l) => l.proc.pid);
  const names = await foregrounds(roots);
  return [...live.values()].map((l) => {
    const command = names.get(l.proc.pid) ?? l.name;
    const { x, y } = l.screen.cursor();
    return {
      paneId: l.id,
      pid: l.proc.pid,
      session: "pty",
      window: 0,
      windowName: l.name,
      index: l.index,
      target: `pty:0.${l.index}`,
      command,
      cwd: l.cwd,
      focused: false,
      isOmp: command === "omp",
      server: SERVER,
      cursor: { x, y },
    };
  });
}

/** What the pane shows, as tmux's `capture-pane -S -lines`; null when the pane is gone. */
export const ptyCapture = (paneId: string, lines: number): Promise<string | null> => live.get(paneId)?.screen.capture(lines) ?? Promise.resolve(null);

/** Types text as it is, no Enter: tmux's `send-keys -l`. False when the pane is gone. */
export function ptyWrite(paneId: string, text: string): boolean {
  const l = live.get(paneId);
  if (!l) return false;
  l.pty.write(text);
  return true;
}

/** Sends one named key (Enter, Tab, C-c, Up, …) as the bytes a terminal sends. False when the pane or the name is unknown. */
export function ptyKey(paneId: string, key: string): boolean {
  const bytes = keyBytes(key) ?? (key === "Space" ? " " : null);
  return bytes === null ? false : ptyWrite(paneId, bytes);
}

/** Clears what is typed on the input line, types `text` literally, then Enter: what `sendLiteralLine` does under tmux. */
export const ptyLiteralLine = (paneId: string, text: string): boolean =>
  ptyKey(paneId, "C-u") && ptyWrite(paneId, text) && ptyKey(paneId, "Enter");

/** Drops the screen and its scrollback. */
export function ptyClear(paneId: string): void {
  live.get(paneId)?.screen.reset();
}

/** The process to stop when the user closes or restarts the agent, or null when the pane is gone. */
export const jobOf = (paneId: string): Promise<{ pid: number; ownsPane: boolean } | null> => {
  const l = live.get(paneId);
  return l ? jobFor(l.proc.pid) : Promise.resolve(null);
};

/** Stops the pane and everything it started: the pane leaves the list when its process exits. */
export async function closePane(paneId: string): Promise<boolean> {
  const l = live.get(paneId);
  if (!l) return false;
  // An interactive shell ignores SIGTERM; hangup is what closes a terminal window.
  try {
    process.kill(l.proc.pid, "SIGHUP");
  } catch {
    // already gone
  }
  return stopJob(l.proc.pid);
}

/** Close, then start the same command again in the same place under the same pane id. */
export async function restartPane(paneId: string): Promise<boolean> {
  const l = live.get(paneId);
  if (!l) return false;
  const { cwd, argv, name, index } = l;
  const pids = await childrenOf(l.proc.pid);
  live.delete(paneId); // so the exit hook does not dispose what we are about to replace
  await killAll(pids, l.proc.pid);
  try {
    l.pty.close();
  } catch {
    // closed with the process
  }
  l.screen.dispose();
  const id = spawnPane(cwd, argv, name, paneId);
  const fresh = id === null ? undefined : live.get(id);
  if (fresh) fresh.index = index;
  return id !== null;
}
