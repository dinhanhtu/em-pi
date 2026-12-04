// The magnifier shown while a finger is held on the screen text: which line and column is under it, and the lines around it.

import type { Span } from "./ansi.ts";

/** The line and column of character `offset` in `text`. */
export function locate(text: string, offset: number): { line: number; col: number } {
  const at = Math.max(0, Math.min(offset, text.length));
  const before = text.slice(0, at);
  const start = before.lastIndexOf("\n") + 1;
  let line = 0;
  for (let i = before.indexOf("\n"); i !== -1; i = before.indexOf("\n", i + 1)) line++;
  return { line, col: at - start };
}

/** The spans cut at line ends, one list per line, so each keeps its colours. */
export function splitLines(spans: Span[]): Span[][] {
  const lines: Span[][] = [[]];
  for (const span of spans) {
    const parts = span.text.split("\n");
    parts.forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (part) lines[lines.length - 1]!.push({ text: part, style: span.style });
    });
  }
  return lines;
}

/** `count` lines centred on `line` (fewer at either end of the text), and where `line` is among them. */
export function around(lines: Span[][], line: number, count = 3): { rows: Span[][]; focus: number } {
  const half = Math.floor(count / 2);
  const from = Math.max(0, Math.min(line - half, lines.length - count));
  const rows = lines.slice(from, from + count);
  return { rows, focus: line - from };
}
