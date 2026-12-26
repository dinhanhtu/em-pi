// Terminal plumbing for the text client: key names from raw input, and text that fits a width without cutting an escape code.

/** Names for what a terminal sends: "up", "enter", "esc", "tab", "backspace", "ctrl-c", "pgup", "delete", "ctrl-left", or the character itself. */
export function parseKeys(data: string): string[] {
  const out: string[] = [];
  const named: [string, string][] = [
    ["\x1b[A", "up"], ["\x1b[B", "down"], ["\x1b[C", "right"], ["\x1b[D", "left"], ["\x1b[5~", "pgup"], ["\x1b[6~", "pgdn"],
    ["\x1b[H", "home"], ["\x1b[F", "end"], ["\x1b[Z", "shift-tab"], ["\x1bOA", "up"], ["\x1bOB", "down"], ["\x1bOC", "right"], ["\x1bOD", "left"],
    ["\x1b[3~", "delete"], ["\x1b[1;5D", "ctrl-left"], ["\x1b[1;5C", "ctrl-right"], ["\x1b[1~", "home"], ["\x1b[4~", "end"],
  ];
  for (let i = 0; i < data.length; ) {
    const hit = named.find(([seq]) => data.startsWith(seq, i));
    if (hit) {
      out.push(hit[1]);
      i += hit[0].length;
      continue;
    }
    const c = data[i]!;
    const code = c.charCodeAt(0);
    if (c === "\x1b") out.push("esc");
    else if (c === "\r" || c === "\n") out.push("enter");
    else if (c === "\t") out.push("tab");
    else if (c === "\x7f" || c === "\b") out.push("backspace");
    else if (code >= 1 && code <= 26) out.push(`ctrl-${String.fromCharCode(code + 96)}`);
    else {
      const point = String.fromCodePoint(data.codePointAt(i)!);
      out.push(point);
      i += point.length;
      continue;
    }
    i++;
  }
  return out;
}

const SGR = /\x1b\[[0-9;]*m/g;
export const visible = (s: string): number => [...s.replace(SGR, "")].length;

/** `s` cut to `width` visible characters (an ellipsis when cut), keeping its colour codes whole and closing them. */
export function clip(s: string, width: number): string {
  if (width <= 0) return "";
  if (visible(s) <= width) return s;
  let out = "";
  let seen = 0;
  for (let i = 0; i < s.length && seen < width - 1; ) {
    const m = /^\x1b\[[0-9;]*m/.exec(s.slice(i));
    if (m) {
      out += m[0];
      i += m[0].length;
      continue;
    }
    const ch = String.fromCodePoint(s.codePointAt(i)!);
    out += ch;
    i += ch.length;
    seen++;
  }
  return `${out}…\x1b[0m`;
}

export function pad(s: string, width: number, right = false): string {
  const fit = clip(s, width);
  const fill = " ".repeat(Math.max(0, width - visible(fit)));
  return right ? fill + fit : fit + fill;
}

/** Plain text broken into lines of at most `width` characters, at spaces where it can. */
export function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    let line = raw.replace(/\t/g, "  ");
    if (!line) {
      out.push("");
      continue;
    }
    while ([...line].length > width) {
      const cut = line.lastIndexOf(" ", width);
      const at = cut > width / 3 ? cut : width;
      out.push(line.slice(0, at).trimEnd());
      line = line.slice(at).trimStart();
    }
    out.push(line);
  }
  return out;
}

export const c = {
  reset: "\x1b[0m",
  bold: (s: string) => `\x1b[1m${s}\x1b[22m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[22m`,
  inverse: (s: string) => `\x1b[7m${s}\x1b[27m`,
  green: (s: string) => `\x1b[32m${s}\x1b[39m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[39m`,
  red: (s: string) => `\x1b[31m${s}\x1b[39m`,
  cyan: (s: string) => `\x1b[36m${s}\x1b[39m`,
};

export const ENTER_SCREEN = "\x1b[?1049h\x1b[?25l";
export const LEAVE_SCREEN = "\x1b[?25h\x1b[?1049l";

/** A frame of lines as one write: each line cleared to its end, the rest of the screen cleared. */
export const frame = (lines: string[], height: number): string => `\x1b[H${lines.slice(0, height).map((l) => `${l}\x1b[K`).join("\r\n")}\x1b[J`;

const SYNC_ON = "\x1b[?2026h";
const SYNC_OFF = "\x1b[?2026l";

/**
 * Paints frames without the flicker of rewriting the whole screen on every poll: only the rows that changed are sent, a frame
 * equal to the last is not sent at all, and each write is one synchronized update (terminals that lack it ignore the markers).
 * A new size repaints everything, since the terminal may have reflowed what was on it. Every row starts from a plain style so
 * a row left unwritten cannot inherit a colour from one that changed.
 */
export class Screen {
  private shown: string[] | null = null;
  private size = "";

  /** The next paint writes every row: something else (an editor) used the terminal meanwhile. */
  reset(): void {
    this.shown = null;
  }

  paint(lines: string[], width: number, height: number): string {
    const next = lines.slice(0, height).map((l) => `\x1b[0m${l}`);
    const prev = this.shown;
    const size = `${width}x${height}`;
    this.shown = next;
    if (!prev || size !== this.size) {
      this.size = size;
      return SYNC_ON + frame(next, height) + SYNC_OFF;
    }
    const out = changedRows(prev, next);
    return out ? SYNC_ON + out + SYNC_OFF : "";
  }
}

/**
 * What turns `prev` into `next`. Scrolling moves a block of rows by a few places, so it is calmer to have the terminal
 * scroll that block and write only the rows that did not come from it than to rewrite every row of the block.
 */
function changedRows(prev: string[], next: string[]): string {
  const rows = Math.max(next.length, prev.length);
  const differs = (from: (row: number) => string | undefined) => {
    const out: number[] = [];
    for (let row = 0; row < rows; row++) if (next[row] !== from(row)) out.push(row);
    return out;
  };
  const paint = (row: number) => `\x1b[${row + 1};1H${next[row] ?? ""}\x1b[K`;
  const direct = differs((row) => prev[row]);
  if (direct.length === 0) return "";
  const lo = direct[0]!;
  const hi = direct[direct.length - 1]!;
  // A shift by k puts row r+k where row r was, inside lo..hi; rows it leaves blank are written like any other change.
  let best = { by: 0, rest: direct };
  for (let by = -(hi - lo); by <= hi - lo; by++) {
    if (by === 0) continue;
    const rest = differs((row) => (row < lo || row > hi ? prev[row] : row + by >= lo && row + by <= hi ? prev[row + by] : undefined));
    if (rest.length < best.rest.length) best = { by, rest };
  }
  // Shifting must save at least a third of the writes to earn its extra sequence.
  if (best.by === 0 || best.rest.length * 3 > direct.length * 2) return direct.map(paint).join("");
  // Blank rows the scroll opens take the default background, not the colour a row happened to end in.
  const scroll = `\x1b[0m\x1b[${lo + 1};${hi + 1}r\x1b[${Math.abs(best.by)}${best.by > 0 ? "S" : "T"}\x1b[r`;
  return scroll + best.rest.map(paint).join("");
}
