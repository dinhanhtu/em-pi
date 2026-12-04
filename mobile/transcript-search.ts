// Word search through a whole transcript, newest match first, read backwards from the end (or a cursor) in chunks
// like `readPage`. One call looks at no more than MAX_SCAN bytes and returns at most `max` matches, with the cursor
// to carry on from, so a session of hundreds of MB is searched in steps rather than in one request.

import { open, stat } from "node:fs/promises";
import { parseLine, type Entry, type LineParser } from "./transcript.ts";

const CHUNK = 1024 * 1024;
const MAX_CHUNK = 32 * 1024 * 1024;
const MAX_SCAN = 64 * 1024 * 1024;
export const MIN_QUERY = 2;
export const MAX_QUERY = 200;

/** A matching message. `at` is where it can be opened: a byte offset of its line (read forward from it with `after`). */
export interface Hit {
  id: string;
  at: number;
  ts: string;
  kind: Entry["kind"];
  tool?: string;
  snippet: string;
}
export interface Hits {
  hits: Hit[];
  cursor: number | null; // carry on before this offset; null once the start is reached
  size: number; // the file's size, for showing how far back the search has got
}

const SNIPPET = 140;

/** The part of `text` around the first match, on one line. */
export function snippet(text: string, lowerQuery: string): string {
  const i = Math.max(text.toLowerCase().indexOf(lowerQuery), 0);
  const from = Math.max(0, i - 40);
  const body = text.slice(from, from + SNIPPET).replace(/\s+/g, " ").trim();
  return `${from > 0 ? "…" : ""}${body}${from + SNIPPET < text.length ? "…" : ""}`;
}

/** The entries of one line that show the query, newest (last) first. */
export function matches(entries: Entry[], at: number, lowerQuery: string): Hit[] {
  return entries
    .filter((e) => e.text.toLowerCase().includes(lowerQuery))
    .reverse()
    .map((e) => ({ id: e.id, at, ts: e.ts, kind: e.kind, ...(e.tool ? { tool: e.tool } : {}), snippet: snippet(e.text, lowerQuery) }));
}

export async function searchPage(file: string, query: string, before?: number, max = 20, lineParser: LineParser = parseLine): Promise<Hits> {
  const lower = query.toLowerCase();
  // The file holds the text JSON-escaped (a quote is `\"`), so look for it that way before parsing the line.
  const raw = JSON.stringify(query).slice(1, -1).toLowerCase();
  const fh = await open(file, "r");
  try {
    const size = (await fh.stat()).size;
    let hi = Math.min(Math.max(before ?? size, 0), size);
    let chunk = CHUNK;
    let scanned = 0;
    const hits: Hit[] = [];
    while (hi > 0 && scanned < MAX_SCAN) {
      const start = Math.max(0, hi - chunk);
      const buf = Buffer.alloc(hi - start);
      await fh.read(buf, 0, buf.length, start);
      scanned += buf.length;
      const firstNl = start > 0 ? buf.indexOf(10) : -1;
      if (start > 0 && (firstNl < 0 || firstNl === buf.length - 1)) {
        if (chunk >= MAX_CHUNK) return { hits, cursor: start, size }; // one line over 32 MB: step past it
        chunk *= 2;
        continue;
      }
      const bodyStart = start > 0 ? firstNl + 1 : 0; // bytes before it are the tail of a line that began earlier
      const lines: { at: number; text: string }[] = [];
      for (let from = bodyStart; from < buf.length; ) {
        const nl = buf.indexOf(10, from);
        const to = nl < 0 ? buf.length : nl;
        if (to > from) lines.push({ at: start + from, text: buf.toString("utf8", from, to) });
        from = to + 1;
      }
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i]!;
        if (line.text.toLowerCase().includes(raw)) hits.push(...matches(lineParser(line.text), line.at, lower));
        if (hits.length >= max) return { hits, cursor: line.at, size };
      }
      hi = start + bodyStart;
    }
    return { hits, cursor: hi > 0 ? hi : null, size };
  } finally {
    await fh.close();
  }
}

/** A file that is not there searches as empty. */
export async function searchFile(file: string, query: string, before?: number, max?: number, lineParser?: LineParser): Promise<Hits> {
  return (await stat(file).catch(() => null)) ? searchPage(file, query, before, max, lineParser) : { hits: [], cursor: null, size: 0 };
}
