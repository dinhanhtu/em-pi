// Searching the text of a terminal screen: where the matches are, and the screen's coloured spans cut at their edges.

import type { Span, Style } from "./ansi.ts";

/** Start offsets of the non-overlapping matches of `query` in `text`, ignoring case. */
export function findStarts(text: string, query: string): number[] {
  if (!query) return [];
  const lower = text.toLowerCase();
  // Lowercasing can change the length of rare characters, which would shift every offset: then compare exactly.
  const [hay, needle] = lower.length === text.length ? [lower, query.toLowerCase()] : [text, query];
  const starts: number[] = [];
  for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, at + needle.length)) starts.push(at);
  return starts;
}

export interface Piece {
  text: string;
  style: Style;
  hit: false | "match" | "current";
}

/** The spans cut where a match begins or ends, each piece saying whether it is inside a match, and inside the `current` one. */
export function highlight(spans: Span[], starts: number[], length: number, current: number): Piece[] {
  if (starts.length === 0 || length === 0) return spans.map((s) => ({ ...s, hit: false }));
  const out: Piece[] = [];
  let offset = 0;
  let m = 0; // first match that may still reach this span
  for (const span of spans) {
    const end = offset + span.text.length;
    while (m < starts.length && starts[m]! + length <= offset) m++;
    let at = offset;
    for (let k = m; at < end; ) {
      const s = k < starts.length ? starts[k]! : Infinity;
      if (s >= end) {
        out.push({ text: span.text.slice(at - offset), style: span.style, hit: false });
        break;
      }
      if (s > at) {
        out.push({ text: span.text.slice(at - offset, s - offset), style: span.style, hit: false });
        at = s;
      }
      const stop = Math.min(end, s + length);
      out.push({ text: span.text.slice(at - offset, stop - offset), style: span.style, hit: k === current ? "current" : "match" });
      at = stop;
      if (stop === s + length) k++;
    }
    offset = end;
  }
  return out;
}
