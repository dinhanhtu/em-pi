// Where a transcript was at a given time. Timestamps grow along the file, so the first message at or after a time is found by
// halving the byte range (a dozen small reads for a session of a gigabyte) and then reading forward from where it ends up.

import { open, stat } from "node:fs/promises";
import { parseLine, readPage, type Entry, type LineParser } from "./transcript.ts";
import { readForward } from "./transcript-forward.ts";

const NARROW = 64 * 1024;
const PAGE = 100;

/** A message to open a session at: `at` is the cursor to read forward from (`after`). */
export interface Spot {
  id: string;
  at: number;
  ts: string;
}
export interface Span {
  first: string;
  last: string;
}

const ms = (e: Entry): number => (e.ts ? Date.parse(e.ts) : NaN);
const spot = (e: Entry): Spot => ({ id: e.id, at: e.at ?? 0, ts: e.ts });

/** The start of the first line that begins at or after `pos`. */
async function lineStart(file: string, pos: number): Promise<number | null> {
  if (pos <= 0) return 0;
  const fh = await open(file, "r");
  try {
    const size = (await fh.stat()).size;
    for (let at = pos - 1; at < size; ) {
      const buf = Buffer.alloc(Math.min(64 * 1024, size - at));
      await fh.read(buf, 0, buf.length, at);
      const nl = buf.indexOf(10);
      if (nl >= 0) return at + nl + 1 < size ? at + nl + 1 : null;
      at += buf.length;
    }
    return null;
  } finally {
    await fh.close();
  }
}

/** The first message that has a time, reading forward from the line at `from`; `next` is where the line after it starts. */
async function firstDated(file: string, from: number, parser: LineParser): Promise<(Spot & { time: number; next: number | null }) | null> {
  for (let pos: number | null = from; pos !== null; ) {
    const page = await readForward(file, pos, 1, parser);
    const e = page.entries.find((x) => !Number.isNaN(ms(x)));
    if (e) return { ...spot(e), time: ms(e), next: page.next };
    pos = page.next;
  }
  return null;
}

/** The first message at or after `time` (epoch ms); the last one when `time` is past the end; null when nothing has a time. */
export async function spotAtTime(file: string, time: number, parser: LineParser = parseLine): Promise<Spot | null> {
  const size = (await stat(file)).size;
  let lo = 0;
  let hi = size;
  while (hi - lo > NARROW) {
    const mid = Math.floor((lo + hi) / 2);
    const start = await lineStart(file, mid);
    const p = start === null ? null : await firstDated(file, start, parser);
    if (!p) hi = mid;
    else if (p.time < time) lo = p.next ?? size;
    else hi = mid;
  }
  let last: Entry | null = null;
  for (let pos: number | null = lo; pos !== null; ) {
    const page = await readForward(file, pos, PAGE, parser);
    for (const e of page.entries) {
      if (Number.isNaN(ms(e))) continue;
      if (ms(e) >= time) return spot(e);
      last = e;
    }
    pos = page.next;
  }
  if (last) return spot(last);
  // The halving ended past the final line: everything is earlier than `time`, so the answer is the newest message.
  const newest = (await readPage(file, undefined, PAGE, parser)).entries.filter((e) => !Number.isNaN(ms(e)));
  return newest.length ? spot(newest[newest.length - 1]!) : null;
}

/** The times of the first and last message. */
export async function spanOf(file: string, parser: LineParser = parseLine): Promise<Span | null> {
  const first = await firstDated(file, 0, parser);
  if (!first) return null;
  const newest = (await readPage(file, undefined, 20, parser)).entries.filter((e) => !Number.isNaN(ms(e)));
  return { first: first.ts, last: newest.at(-1)?.ts ?? first.ts };
}
