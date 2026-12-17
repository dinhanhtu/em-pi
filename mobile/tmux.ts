// tmux shell-out helpers for the mobile dashboard.
// All reads/writes are scoped to a specific pane id (e.g. "%12") — pane ids
// are stable across pane creation/removal, unlike session:window.index
// coordinates, so every write targets the id, never the coordinate.

import { $ } from "bun";
import { ProcessTree, listProcesses } from "./proctree.ts";

export interface PaneInfo {
  paneId: string;
  pid: number; // tmux's #{pane_pid} — the process tmux directly spawned in this pane
  session: string;
  window: number;
  windowName: string;
  index: number;
  target: string; // human-readable session:window.pane label
  command: string;
  cwd: string;
  focused: boolean;
  isOmp: boolean;
  /** The tmux server's pid: pane ids start again from %0 when tmux does, so a pane is only the same one under the same server. */
  server: string;
  /** Where the terminal cursor is on the visible screen (0-based column and row), which tells a draft from a suggestion in an agent's input box. */
  cursor: { x: number; y: number };
}

const FIELDS = [
  "#{session_name}",
  "#{window_index}",
  "#{window_name}",
  "#{pane_index}",
  "#{pane_id}",
  "#{pane_pid}",
  "#{pane_current_command}",
  "#{pane_current_path}",
  "#{pane_active}",
  "#{pid}",
  "#{cursor_x}",
  "#{cursor_y}",
];

export async function listPanes(): Promise<PaneInfo[]> {
  const res = await $`tmux list-panes -a -F ${FIELDS.join("\t")}`.nothrow().quiet();
  if (res.exitCode !== 0) return [];
  const lines = res.stdout.toString("utf8").split("\n").filter(Boolean);
  const panes = lines.map((line) => {
    const parts = line.split("\t");
    const session = parts[0] ?? "";
    const windowIdx = parts[1] ?? "0";
    const windowName = parts[2] ?? "";
    const paneIdx = parts[3] ?? "0";
    const paneId = parts[4] ?? "";
    const pid = parts[5] ?? "0";
    const command = parts[6] ?? "";
    const cwd = parts[7] ?? "";
    const active = parts[8] ?? "0";
    const server = parts[9] ?? "";
    const cursor = { x: Number(parts[10]) || 0, y: Number(parts[11]) || 0 };
    return {
      paneId,
      pid: Number(pid),
      session,
      window: Number(windowIdx),
      windowName,
      index: Number(paneIdx),
      target: `${session}:${windowIdx}.${paneIdx}`,
      command,
      cwd,
      focused: active === "1",
      isOmp: command === "omp",
      server,
      cursor,
    };
  });
  return resolveNono(panes);
}

/** `nono run` keeps an agent on a pty of its own, so tmux reports `nono`; the pane's agent is what nono runs. */
async function resolveNono(panes: PaneInfo[]): Promise<PaneInfo[]> {
  if (!panes.some((p) => p.command === "nono")) return panes;
  const tree = new ProcessTree(await listProcesses());
  return panes.map((p) => {
    const command = p.command === "nono" ? (tree.childCommOf(p.pid, "nono") ?? p.command) : p.command;
    return { ...p, command, isOmp: command === "omp" };
  });
}

export async function capturePane(paneId: string, lines = 30, color = false): Promise<string> {
  const flags = color ? ["-p", "-e"] : ["-p"];
  const res = await $`tmux capture-pane -t ${paneId} ${flags} -S -${lines}`.nothrow().quiet();
  if (res.exitCode !== 0) return "";
  return res.stdout.toString("utf8");
}

/** Leaves tmux's scrollback view (copy mode) on the pane, which puts it back at the live bottom; false when there is no such pane. Harmless when it is not scrolled. */
export async function leaveScrollback(paneId: string): Promise<boolean> {
  return (await $`tmux copy-mode -q -t ${paneId}`.nothrow().quiet()).exitCode === 0;
}

/** Where the pane is in its scrollback: `scrolled` is whether tmux shows it (copy mode) instead of the live bottom; `canTop` whether there is history above what is shown. Null when there is no such pane. */
export async function scrollState(paneId: string): Promise<{ scrolled: boolean; canTop: boolean } | null> {
  // Listed rather than asked about by id: tmux answers for the current pane when the id does not exist.
  const res = await $`tmux list-panes -a -F ${"#{pane_id} #{pane_in_mode} #{?pane_in_mode,#{scroll_position},0} #{history_size}"}`.nothrow().quiet();
  if (res.exitCode !== 0) return null;
  const line = res.stdout.toString("utf8").split("\n").find((l) => l.startsWith(`${paneId} `));
  if (line === undefined) return null;
  const [, mode, above, history] = line.split(" ");
  return { scrolled: mode === "1", canTop: Number(history) > Number(above) };
}

/** Scrolls the pane's tmux scrollback view to its first line; false when there is no such pane. Harmless when there is no history. */
export async function scrollToTop(paneId: string): Promise<boolean> {
  if ((await $`tmux copy-mode -t ${paneId}`.nothrow().quiet()).exitCode !== 0) return false;
  await $`tmux send-keys -t ${paneId} -X history-top`.nothrow().quiet();
  return true;
}

/** Drops the pane's scrollback (what is above its visible screen). */
export async function clearHistory(paneId: string): Promise<void> {
  await $`tmux clear-history -t ${paneId}`.nothrow().quiet();
}

/** Where the cursor sits on the pane's visible screen. Null when there is no such pane. */
export async function cursorOf(paneId: string): Promise<{ x: number; y: number } | null> {
  const at = (await $`tmux display-message -p -t ${paneId} ${"#{cursor_x} #{cursor_y}"}`.nothrow().quiet().text()).trim();
  const [x, y] = at.split(" ").map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? { x: x!, y: y! } : null;
}

export async function sendKey(paneId: string, key: string): Promise<void> {
  await $`tmux send-keys -t ${paneId} ${key}`.nothrow().quiet();
}

/** Types `text` as it is, with no Enter and without clearing the line. */
export async function sendText(paneId: string, text: string): Promise<void> {
  await $`tmux send-keys -t ${paneId} -l -- ${text}`.nothrow().quiet();
}

/** Removes the pane and whatever runs in it; tmux drops the window with its last pane. */
export async function killPane(paneId: string): Promise<boolean> {
  return (await $`tmux kill-pane -t ${paneId}`.nothrow().quiet()).exitCode === 0;
}

/**
 * Clears whatever is currently typed on the pane's input line, types `text`
 * literally (so leading `/` isn't reinterpreted by tmux's key-name parser),
 * then submits it with Enter. Mirrors what a person would do by hand after
 * tabbing into the pane, including discarding any half-typed input already
 * there — callers must only invoke this on panes they intend to drive.
 */
export async function sendLiteralLine(paneId: string, text: string): Promise<void> {
  await sendKey(paneId, "C-u");
  await $`tmux send-keys -t ${paneId} -l -- ${text}`.nothrow().quiet();
  await sendKey(paneId, "Enter");
}

// Matches the plain-text form of the /collab web link, e.g.
// "my.omp.sh/#mgAYTZwEnpRQtca0CTgn-Q.gdJUbTovD94ofDaa8YvhY0-ty16w4fn8PgB6PLnoA30"
// printed by the host session. Deliberately does not match the
// `omp join "<room>.<key>"` terminal form on the preceding line.
const COLLAB_LINK_RE = /[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\/#[\w-]+\.[\w-]+/g;

// Scrollback can contain an older /collab (or /collab view) link above a
// newer one — e.g. re-running /collab view after /collab. Always take the
// last match so a fresh command's output wins over stale history still
// within the captured window.
export function extractCollabLink(captured: string): string | null {
  const matches = [...captured.matchAll(COLLAB_LINK_RE)];
  if (matches.length === 0) return null;
  const raw = matches[matches.length - 1]![0];
  return raw.startsWith("http") ? raw : `https://${raw}`;
}
