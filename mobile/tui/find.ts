// Finding text in an open pane's screen: where the matches are across the captured lines, and the rows with them
// marked in reverse video (the one being looked at underlined as well) without losing the colours the agent drew.
import { findStarts } from "../web/src/find.ts";

const SGR = /\x1b\[[0-9;]*m/g;

/** The row as the person sees it, with the colour codes taken out. */
export const plainRow = (row: string): string => row.replace(SGR, "");

/** One match: the captured row it is on, and where it starts in that row's plain text. */
export interface Hit {
  row: number;
  at: number;
}

/** Every match of `query` in the rows, top to bottom and left to right, ignoring case as the phone's find bar does. */
export function findHits(rows: readonly string[], query: string): Hit[] {
  if (!query) return [];
  const hits: Hit[] = [];
  rows.forEach((row, i) => {
    for (const at of findStarts(plainRow(row), query)) hits.push({ row: i, at });
  });
  return hits;
}

/** The match an index points at: the last one when the index is before the first, which is where a new query starts. */
export const hitAt = (hits: readonly Hit[], index: number): Hit | undefined => (index < 0 ? hits[hits.length - 1] : hits[Math.min(index, hits.length - 1)]);

const ON = "\x1b[7m";
const HERE = "\x1b[7m\x1b[4m";
const OFF = "\x1b[27m";
const HERE_OFF = "\x1b[24m\x1b[27m";

/** The row with each match reversed, and the match at `current` (its plain-text offset, or -1) underlined too. */
export function markRow(row: string, query: string, current: number): string {
  const starts = findStarts(plainRow(row), query);
  if (query === "" || starts.length === 0) return row;
  const width = query.length;
  const out: string[] = [];
  let seen = 0; // plain-text offset of the next character to copy
  let next = 0; // first match that may still be open
  let open = false;
  for (let i = 0; i < row.length; ) {
    if (open && seen === starts[next]! + width) {
      out.push(starts[next] === current ? HERE_OFF : OFF);
      open = false;
      next++;
    }
    if (row[i] === "\x1b") {
      const sgr = /^\x1b\[[0-9;]*m/.exec(row.slice(i));
      if (sgr) {
        out.push(sgr[0]);
        i += sgr[0].length;
        // A reset inside a match would take the reverse video with it: put it back.
        if (open && (sgr[0] === "\x1b[0m" || sgr[0] === "\x1b[m")) out.push(starts[next] === current ? HERE : ON);
        continue;
      }
    }
    if (!open && next < starts.length && starts[next] === seen) {
      out.push(starts[next] === current ? HERE : ON);
      open = true;
    }
    out.push(row[i]!);
    seen++;
    i++;
  }
  if (open) out.push(starts[next] === current ? HERE_OFF : OFF);
  return out.join("");
}