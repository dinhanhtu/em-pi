// One `rex events` stream tells the server when something happened in a rex pane, so nothing has to ask every second.
// omp (and any program that speaks OSC 9/777/7501) reports "done", "blocked" and desktop notifications through rex; a pane
// opening, closing or changing its foreground program changes the pane list. Each of those is a signal; everything else
// (title spinners, client joins) is dropped before it is parsed.

import { forgetMemo } from "./rex-memo.ts";

/** What a rex event means to the dashboard. `attention`: an agent finished, asked, or rang. `process`: a pane's foreground program changed. `layout`: sessions or blocks came or went. */
export type RexSignal = { kind: "attention" | "process" | "layout" };

const ATTENTION = new Set(["desktop_notification", "bell", "program_status_changed", "child_exited"]);
const LAYOUT = new Set(["block_created", "block_closed", "session_view_changed"]);

/** The signal one line of `rex events --json` carries, or null for the many events nobody reacts to. */
export function parseRexEvent(line: string): RexSignal | null {
  // The spinner in a working agent's title fires ~12 times a second, and every rex CLI call joins and leaves: skip both unparsed.
  if (line.includes('"name":"title_changed"') || line.includes("client_")) return null;
  let msg: { type?: string; payload?: { event?: { type?: string; payload?: { name?: string } } } };
  try {
    msg = JSON.parse(line);
  } catch {
    return null;
  }
  if (msg.type === "session_created" || msg.type === "session_destroyed") return { kind: "layout" };
  const ev = msg.payload?.event;
  if (!ev?.type) return null;
  if (LAYOUT.has(ev.type)) return { kind: "layout" };
  if (ev.type !== "block_event") return null;
  const name = ev.payload?.name ?? "";
  if (ATTENTION.has(name)) return { kind: "attention" };
  return name === "process_changed" ? { kind: "process" } : null;
}

let live = false;

// When each block last said anything (a title, a notification, a program change). A screen read stays good until its block speaks again.
const lastSaid = new Map<string, number>();
const BLOCK_ID = '"block_id":"';

/** The short block id a raw event line is about, or null when it is about no block. */
export function blockOfLine(line: string): string | null {
  const at = line.indexOf(BLOCK_ID);
  if (at < 0) return null;
  const end = line.indexOf('"', at + BLOCK_ID.length);
  return end < 0 ? null : line.slice(end - 6, end);
}

/** When block `short` last emitted an event, or 0 if not since the stream started. */
export const lastSaidAt = (short: string): number => lastSaid.get(short) ?? 0;

/** Marks a block as changed now: a key sent to it counts, because its screen is about to change. */
export const touchBlock = (short: string, at = Date.now()): void => void lastSaid.set(short, at);

/** True while the event stream is connected: the periodic polls can then slow down to a safety net. */
export const rexEventsLive = (): boolean => live;

/** The pane list is reloaded at most this often after events say it changed. */
const RELIST_MS = 1_500;
let relistTimer: ReturnType<typeof setTimeout> | null = null;

/** Makes the next pane-list ask reload, soon and once for a burst of events. */
export function relistSoon(): void {
  relistTimer ??= setTimeout(() => {
    relistTimer = null;
    forgetMemo("panes");
  }, RELIST_MS);
  relistTimer.unref?.();
}

export type Stream = { out: ReadableStream<Uint8Array>; exited: Promise<unknown> };
const openStream = (): Stream => {
  const proc = Bun.spawn(["rex", "--autostart=false", "events", "--all", "--json"], { stdin: "ignore", stdout: "pipe", stderr: "ignore" });
  return { out: proc.stdout, exited: proc.exited };
};

async function* lines(out: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of out) {
    rest += decoder.decode(chunk, { stream: true });
    let at: number;
    while ((at = rest.indexOf("\n")) >= 0) {
      yield rest.slice(0, at);
      rest = rest.slice(at + 1);
    }
  }
}

/**
 * Follows the rex event stream for as long as the server runs, reconnecting after it drops (rex not installed, its server
 * restarted). `onSignal` hears attention and process events; the pane list is told to reload on its own for any signal but attention.
 */
export function startRexEvents(onSignal: (s: RexSignal) => void, open: () => Stream = openStream, retryMs = 10_000): void {
  const run = async (): Promise<void> => {
    let stream: Stream | null = null;
    const up = setTimeout(() => void (live = stream !== null), 1_500);
    try {
      stream = open();
      for await (const line of lines(stream.out)) {
        const block = blockOfLine(line);
        if (block) lastSaid.set(block, Date.now());
        const s = parseRexEvent(line);
        if (!s) continue;
        if (s.kind !== "attention") relistSoon();
        onSignal(s);
      }
    } catch {
      // rex missing or the stream broke: fall through to the retry
    }
    clearTimeout(up);
    live = false;
    setTimeout(() => void run(), retryMs).unref?.();
  };
  void run();
}
