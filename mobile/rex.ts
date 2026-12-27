// rex (https://www.superlogical.com/rex) as an extra pane source beside tmux.
// rex blocks join the pane list with ids shaped "rx:<short>", where <short> is the tail of the block id that
// `rex block ls` prints. Everything the dashboard reads, types or opens (rex-open.ts) goes through the rex CLI with --autostart=false:
// a dashboard poll must never start a rex server the person did not start. No rex binary or no live server means
// no rex panes, and the dashboard stays exactly as it was.
//
// What rex does not give us: a copy-mode scroll view (the phone hides those buttons, as on the pty backend),
// a cursor position (a draft in an agent's input box reads as no draft), and a colored capture (plain text only).

import { existsSync, statSync } from "node:fs";
import { basename, delimiter, join } from "node:path";
import { forgetMemo, memo, resetMemo } from "./rex-memo.ts";
import { inSession, noteSession, resetSessions } from "./rex-session.ts";
import { lastGood, recent, resetLastGood } from "./rex-stale.ts";
import { limiter } from "./single-flight.ts";
import { lastSaidAt, rexEventsLive, touchBlock } from "./rex-events.ts";
import { blankRow, vtToSgr } from "./rex-vt.ts";
import type { PaneInfo } from "./tmux.ts";

export const REX_PREFIX = "rx:";
/** While the event stream is up, rex says when the list changed, so this is only the safety net. */
const LIST_TTL_MS = 5_000;
const LIST_TTL_LIVE_MS = 60_000;
/** A relist asks rex about a block's process again only when the block has spoken since, or after this long (a cwd change makes no event). */
const PROC_TTL_MS = 20_000;
/** rex calls in flight at once while listing: one per terminal block, all at once, was 45 child processes per relist. */
const LIST_AT_ONCE = 4;

/** Whether this pane id names a rex block rather than a tmux pane or a pty pane. */
export const isRex = (paneId: string): boolean => paneId.startsWith(REX_PREFIX);

/** The rex block id (the short form the rex CLI prints) behind a pane id. */
export const blockOf = (paneId: string): string => paneId.slice(REX_PREFIX.length);

/** The short block id rex prints for a full "block:…-a1aa3bc39dd9" id. */
export const shortId = (blockId: string): string => blockId.slice(-6);

export type Run = (args: string[], timeout?: string) => Promise<string | null>;

// Global flags go before the subcommand: after a `--` separator rex would read them as part of the sent text.
// Bun.spawn, not Bun's `$`: parsing a shell script for each of the ~3 calls a pane's read makes cost more CPU than rex's answer,
// and a list of 25 panes spent most of its second or two there.
export const realRun: Run = async (args, timeout = "5s") => {
  try {
    const proc = Bun.spawn(["rex", "--autostart=false", "--timeout", timeout, ...args], { stdin: "ignore", stdout: "pipe", stderr: "ignore" });
    const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return code === 0 ? out : null;
  } catch {
    return null; // no rex binary on PATH
  }
};

// --- availability -------------------------------------------------------------------------------------------

const onPath = (name: string): string | null => {
  for (const dir of (process.env.PATH ?? "").split(delimiter)) {
    if (!dir) continue;
    const file = join(dir, name);
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
};

let statusMemo: { at: number; value: boolean } | null = null;

/** Whether the rex binary is on PATH, re-checked every 30 s so installing it shows up without a restart. */
export function rexInstalled(which = onPath, now = Date.now()): boolean {
  if (statusMemo && now - statusMemo.at < 30_000) return statusMemo.value;
  const value = which("rex") !== null;
  statusMemo = { at: now, value };
  return value;
}

/** Test hook: forget the cached PATH answer. */
export function resetRexStatus(): void {
  statusMemo = null;
}

// --- listing -------------------------------------------------------------------------------------------------

type RexBlock = { block_id: string; label?: string; flavor?: string; host_id?: string };
type RexWindow = { window_id: string; label?: string; focused_block_id?: string; layers?: { blocks?: RexBlock[] }[] };
type RexView = { label?: string; active_window_id?: string; windows?: RexWindow[] };

const TERMINAL_FLAVOR = "com.superlogical.terminal.";

type ProcInfo = {
  foreground?: { pid?: number; name?: string; argv0?: string; invoked_path?: string };
  child?: { pid?: number; cwd?: string };
};

/**
 * What the person started in the block, which is what the dashboard compares against agent and shell names.
 * rex's `name` is the process's own file name, so an omp run reads "cli.js" (the bun script) even though the
 * person typed `omp`; `invoked_path` keeps that launcher, and a login shell's argv0 drops its leading "-".
 */
const invokedName = (proc: NonNullable<ProcInfo["foreground"]>): string =>
  (proc.invoked_path ? basename(proc.invoked_path) : "") || (proc.argv0 ?? proc.name ?? "").replace(/^-/, "");

/** Pane infos from one session view plus the process info of each terminal block (keyed by short id). */
export function viewToPanes(view: RexView, label: string, procs: Map<string, ProcInfo | null>): PaneInfo[] {
  const panes: PaneInfo[] = [];
  for (const [w, win] of (view.windows ?? []).entries()) {
    for (const block of (win.layers ?? []).flatMap((l) => l.blocks ?? [])) {
      if (!block.flavor?.startsWith(TERMINAL_FLAVOR)) continue;
      const short = shortId(block.block_id);
      const proc = procs.get(short);
      const command = proc?.foreground ? invokedName(proc.foreground) : "";
      panes.push({
        paneId: REX_PREFIX + short,
        pid: proc?.foreground?.pid ?? proc?.child?.pid ?? 0,
        session: label,
        window: w + 1,
        windowName: win.label ?? `Window ${short}`,
        index: panes.length,
        target: `${label}:${w + 1}.${panes.length}`,
        command,
        cwd: proc?.child?.cwd ?? "",
        focused: win.window_id === view.active_window_id && block.block_id === win.focused_block_id,
        isOmp: command === "omp",
        server: block.host_id ?? "",
        cursor: { x: 0, y: 0 },
      });
    }
  }
  return panes;
}

// `rex ls` needs --json to answer in JSON; `rex api call` and `rex block call` already return JSON and reject the flag.
const json = async <T, >(run: Run, args: string[]): Promise<T | null> => {
  const out = await run(args);
  if (out === null) return null;
  try {
    return JSON.parse(out) as T;
  } catch {
    return null;
  }
};

let sizeMemo = new Map<string, { rows: number; at: number }>();
// Concurrent callers share one rex process: a slow rex server otherwise gets a new call per poll on top of the pending ones.
let sizeInflight = new Map<string, Promise<number>>();

/** The block's visible rows, which is what a "no extra scrollback" capture returns. Cached briefly. */
export async function rowsOf(run: Run, short: string, now = Date.now()): Promise<number> {
  const hit = sizeMemo.get(short);
  if (hit && now - hit.at < 5_000) return hit.rows;
  const pending = sizeInflight.get(short);
  if (pending) return pending;
  const call = (async () => {
    const size = await json<{ rows?: number }>(run, inSession(short, ["block", "call", "size", "--block", short]));
    const rows = Number(size?.rows) || 24;
    sizeMemo.set(short, { rows, at: now });
    return rows;
  })().finally(() => sizeInflight.delete(short));
  sizeInflight.set(short, call);
  return call;
}

/** Every terminal block of every live rex session, as panes. Empty without a rex server. */
export const rexPanes = (run: Run = realRun, now = Date.now()): Promise<PaneInfo[]> => memo("panes", rexEventsLive() ? LIST_TTL_LIVE_MS : LIST_TTL_MS, now, () => listRexPanes(run, now));

/**
 * Resolves once rex lists `paneId` (or after `timeoutMs`). A block `rex run` just made shows in the listing only after its shell
 * has started, and the phone opens the pane page the moment the open returns: asked sooner, the page said "This pane has closed".
 */
export async function rexWaitListed(paneId: string, run: Run = realRun, timeoutMs = 10_000, pollMs = 250): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    forgetMemo("panes");
    if ((await rexPanes(run)).some((p) => p.paneId === paneId)) return true;
    if (Date.now() >= until) return false;
    await Bun.sleep(pollMs);
  }
}

async function listRexPanes(run: Run, now: number): Promise<PaneInfo[]> {
  if (!rexInstalled(undefined, now)) return [];
  const slot = limiter(LIST_AT_ONCE);
  const listing = lastGood("ls", await slot(() => json<{ sessions?: { session_id: string; label: string }[] }>(run, ["ls", "--json"])), now, 30_000);
  const sessions = listing?.sessions ?? [];
  if (!sessions.length) return [];
  const per = await Promise.all(
    sessions.map(async (s) => {
      const view = lastGood(`view:${s.label}`, await slot(() => json<RexView>(run, ["api", "call", "-s", s.label, "session.view"])), now, 60_000);
      if (!view?.windows) return [];
      const blocks = view.windows.flatMap((win) => (win.layers ?? []).flatMap((l) => l.blocks ?? []));
      const terminals = blocks.filter((b) => b.flavor?.startsWith(TERMINAL_FLAVOR));
      const procs = new Map<string, ProcInfo | null>();
      await Promise.all(
        terminals.map(async (b) => {
          const short = shortId(b.block_id);
          noteSession(short, s.label);
          const key = `proc:${short}`;
          const known = rexEventsLive() ? recent<ProcInfo>(key, now, PROC_TTL_MS, lastSaidAt(short)) : null;
          procs.set(short, known ?? lastGood(key, await slot(() => json<ProcInfo>(run, inSession(short, ["block", "call", "process", "--block", short]))), now, 60_000));
        }),
      );
      return viewToPanes(view, s.label, procs);
    }),
  );
  return per.flat();
}

/** Test hook: forget the cached sizes. */
export function resetRexCache(): void {
  sizeMemo = new Map();
  sizeInflight = new Map();
  resetMemo();
  resetSessions();
  statusMemo = null;
  resetLastGood();
}

// --- reading and typing --------------------------------------------------------------------------------------

/** The block's screen plus `lines` above it, as tmux's capture-pane -S -lines; `color` keeps the colour as SGR, as capture-pane -e. */
export async function rexCapture(paneId: string, lines = 30, color = false, run: Run = realRun): Promise<string> {
  const short = blockOf(paneId);
  // Plain reads (the watchers, the pane cards) reuse a screen while its block has said nothing since: rex reports a title,
  // notification or program change for anything an agent does, so an unchanged block shows the same screen. The age cap
  // covers plain output that makes no event. Coloured reads are the live view and always go to rex.
  const key = `${short}:${lines}`;
  const hit = !color && rexEventsLive() ? screens.get(key) : undefined;
  if (hit && Date.now() - hit.at < SCREEN_MAX_AGE_MS && lastSaidAt(short) <= hit.at) return hit.text;
  const text = await readScreen(short, lines, color, run);
  if (!color && rexEventsLive()) screens.set(key, { at: Date.now(), text });
  return text;
}

const screens = new Map<string, { at: number; text: string }>();
const SCREEN_MAX_AGE_MS = 20_000;

async function readScreen(short: string, lines: number, color: boolean, run: Run): Promise<string> {
  const out = await run(inSession(short, ["capture", "-b", short, color ? "--format=vt" : "--format=text", "--trim"]));
  if (out === null) return "";
  const want = (await rowsOf(run, short)) + (lines > 0 ? lines : 0);
  const all = (color ? vtToSgr(out) : out).split("\n");
  while (all.length && blankRow(all[all.length - 1]!)) all.pop();
  return all.slice(-want).join("\n") + "\n";
}

// tmux key names -> rex's binding syntax. Single letters and C-/M- pairs are built by rexKey().
const NAMED: Record<string, string> = {
  Enter: "enter",
  Escape: "esc",
  Tab: "tab",
  Space: "space", // without it the word is typed into the block, as a space bar press in a picker is meant to tick a box
  BSpace: "backspace",
  BTab: "shift+tab",
  Home: "home",
  End: "end",
  DC: "delete",
  PageUp: "pageup",
  PageDown: "pagedown",
  Up: "up",
  Down: "down",
  Left: "left",
  Right: "right",
};

/** The rex key name for a tmux key name, or null for one rex cannot take (then it is typed as text). */
export function rexKey(key: string): string | null {
  if (NAMED[key]) return NAMED[key];
  const mod = /^([CM])-(.)$/.exec(key);
  if (mod) return `${mod[1] === "C" ? "ctrl" : "alt"}+${mod[2]}`;
  return /^[A-Za-z0-9]$/.test(key) ? key : null;
}

export async function rexSendKey(paneId: string, key: string, run: Run = realRun): Promise<void> {
  const name = rexKey(key);
  if (name === null) await run(inSession(blockOf(paneId), ["send", "-b", blockOf(paneId), "--", key]));
  else await run(inSession(blockOf(paneId), ["send-key", "-b", blockOf(paneId), name]));
  touchBlock(blockOf(paneId)); // the screen changes now: a read cached before this is stale
}

export async function rexSendText(paneId: string, text: string, run: Run = realRun): Promise<void> {
  await run(inSession(blockOf(paneId), ["send", "-b", blockOf(paneId), "--", text]));
  touchBlock(blockOf(paneId));
}

/** Clear the input line, type the text, submit it — the rex shape of tmux's sendLiteralLine. */
export async function rexSendLiteralLine(paneId: string, text: string, run: Run = realRun): Promise<void> {
  await rexSendKey(paneId, "C-u", run);
  await rexSendText(paneId, text, run);
  await rexSendKey(paneId, "Enter", run);
}

export async function rexClear(paneId: string, run: Run = realRun): Promise<void> {
  await run(inSession(blockOf(paneId), ["block", "call", "clear", "--block", blockOf(paneId)]));
}

/** Close the block: rex ends the program running in it, so this really stops the pane. */
export async function rexStop(paneId: string, run: Run = realRun): Promise<boolean> {
  return (await run(inSession(blockOf(paneId), ["block", "close", blockOf(paneId)]))) !== null;
}
