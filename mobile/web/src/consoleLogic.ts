// Pure parts of the Console view, kept apart from React so bun tests them.

/** True when the command runs sudo: it asks for a password, which the log has no terminal to read, so it belongs in a shell. */
export function needsTerminal(command: string): boolean {
  return /(?:^|[;&|({`\n]|\$\()\s*(?:[A-Za-z_]\w*=\S*\s+)*sudo(?:\s|$)/.test(command);
}

/** A path as one shell word: left bare when that is safe, else single-quoted. */
export function shellWord(path: string): string {
  return /^[\w@%+=:,./~-]+$/.test(path) ? path : `'${path.replace(/'/g, `'\\''`)}'`;
}

/** `text` put where the caret is (replacing a selection), a space either side when it would otherwise run into a word. */
export function insertAt(value: string, start: number, end: number, text: string, spaced = false): { value: string; caret: number } {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const pre = spaced && before && !/\s$/.test(before) ? " " : "";
  const post = spaced && after && !/^\s/.test(after) ? " " : "";
  const inserted = pre + text + post;
  return { value: before + inserted + after, caret: before.length + pre.length + text.length + post.length };
}

/** Walks the commands run before (oldest first, repeats dropped): `at` is a place in the list, or its length for the line being typed. */
export function stepHistory(history: string[], at: number, dir: -1 | 1): number {
  return Math.min(history.length, Math.max(0, at + dir));
}

/** "3.2 s", "1m 05s": how long a run took or has taken. */
export function took(started: number, ended: number | null, now = Date.now()): string {
  const s = Math.max(0, ((ended ?? now) - started) / 1000);
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  return `${Math.floor(s / 60)}m ${String(Math.floor(s % 60)).padStart(2, "0")}s`;
}
/** Whitespace, newlines included, to single spaces: the agent's input is one line, so a log is flattened to fit it. */
const flat = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * The message handed to the pane's agent to fix a console run: what was run, how it ended, and the part of its output the
 * person selected (or the whole of it). When that is too long, the tail is kept, since the error is usually at the end.
 */
export function agentAsk(command: string, exit: number | null, part: string, max = 4000): string {
  const head = `Console command \`${flat(command).slice(0, 800)}\` ${exit ? `failed (exit ${exit})` : "finished"}. Output: `;
  const tail = " Please fix it.";
  const log = flat(part);
  const room = Math.max(0, max - head.length - tail.length);
  const kept = log.length > room ? `\u2026${log.slice(Math.max(0, log.length - room + 1))}` : log;
  return `${head}${kept}${tail}`;
}

/**
 * Whether a failed console read says the pane is gone (the list's only 404 is the pane that no longer resolves). The log is
 * polled every second, so a page left open on a closed pane asked 65 times in vain; only the 404 stops it, a blip keeps asking.
 */
/** Where `query` occurs in `text`, ignoring case, without overlap: the start of each match. Capped so a one-letter search of a huge log stays cheap. */
export function findAll(text: string, query: string, cap = 5000): number[] {
  const out: number[] = [];
  if (!query) return out;
  const hay = text.toLowerCase();
  const needle = query.toLowerCase();
  for (let at = hay.indexOf(needle); at >= 0 && out.length < cap; at = hay.indexOf(needle, at + needle.length)) out.push(at);
  return out;
}

/** A line of output told apart from the rest by its text and by how many identical lines come before it (its own text is cut to 300 characters). */
export interface LineRef { text: string; nth: number }
const LINE_KEY = 300;

/** The line `offset` falls on in `text`, or null for a blank one. */
export function lineAt(text: string, offset: number): LineRef | null {
  const start = offset <= 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
  const nl = text.indexOf("\n", start);
  const line = text.slice(start, nl < 0 ? text.length : nl);
  if (!line.trim()) return null;
  const key = line.slice(0, LINE_KEY);
  const nth = text.slice(0, start).split("\n").filter((l) => l.slice(0, LINE_KEY) === key).length;
  return { text: key, nth };
}

/** Where `ref`'s line is in `text`. Output slides and gets filtered, so when fewer identical lines remain than `nth` asks for, the last of them stands in. */
export function findLine(text: string, ref: LineRef): { start: number; end: number } | null {
  let start = 0;
  let seen = 0;
  let last: { start: number; end: number } | null = null;
  while (start <= text.length) {
    const nl = text.indexOf("\n", start);
    const end = nl < 0 ? text.length : nl;
    if (text.slice(start, end).slice(0, LINE_KEY) === ref.text) {
      last = { start, end };
      if (seen++ === ref.nth) return last;
    }
    if (nl < 0) break;
    start = nl + 1;
  }
  return last;
}

const ERROR_LINE = /\b(error|fatal|panic|exception|traceback|failed|failure)\b|\berr!|^\s*FAIL\b/i;
const NOT_AN_ERROR = /\b(0|no|zero|without)\s+(errors?|failures?|failed)\b/i;

/** Where the first line that reads like an error sits in `text` (start of the line, and its end before the line break), or null. A summary such as "0 errors" is not one. */
export function firstErrorLine(text: string): { start: number; end: number } | null {
  let start = 0;
  while (start <= text.length) {
    const nl = text.indexOf("\n", start);
    const end = nl < 0 ? text.length : nl;
    const line = text.slice(start, end);
    if (ERROR_LINE.test(line) && !NOT_AN_ERROR.test(line)) return { start, end };
    if (nl < 0) break;
    start = nl + 1;
  }
  return null;
}

/** The lines of coloured output that contain `query` (ignoring case), still coloured: a span is cut at each line break so a colour carries across lines it started on. */
export function keepLines<S extends { text: string }>(spans: S[], query: string): S[] {
  const needle = query.toLowerCase();
  const lines: S[][] = [[]];
  for (const sp of spans) {
    sp.text.split(/(?<=\n)/).forEach((part) => {
      lines[lines.length - 1]!.push({ ...sp, text: part });
      if (part.endsWith("\n")) lines.push([]);
    });
  }
  return lines.filter((l) => l.map((sp) => sp.text).join("").toLowerCase().includes(needle)).flat();
}

/** One coloured span (`text`, starting at `pos` of the whole output) cut at the matches inside it. `hit` is the index of the match a piece belongs to, or -1. */
export function markPieces(text: string, pos: number, starts: number[], len: number, from = 0): { text: string; hit: number }[] {
  const out: { text: string; hit: number }[] = [];
  const end = pos + text.length;
  let at = pos;
  for (let i = from; i < starts.length && starts[i]! < end; i++) {
    const s = starts[i]!;
    const e = s + len;
    if (e <= pos) continue;
    if (s > at) out.push({ text: text.slice(at - pos, s - pos), hit: -1 });
    const from2 = Math.max(s, at);
    out.push({ text: text.slice(from2 - pos, Math.min(e, end) - pos), hit: i });
    at = Math.min(e, end);
  }
  if (at < end) out.push({ text: text.slice(at - pos), hit: -1 });
  return out;
}

export const consoleGone = (err: unknown): boolean => (err as { status?: number } | null)?.status === 404;
