// Forward-paged reader for the same JSONL transcripts `readPage` reads backwards: the oldest messages first, so a
// session can be opened at its true start without paging back through all of it. The cursor is the byte offset of
// the first line not yet returned; null once the end of the file is reached.

import { open } from "node:fs/promises";
import { pageSize, parseLine, type Entry, type LineParser } from "./transcript.ts";
import { withUploadImages } from "./upload-view.ts";

const CHUNK = 1024 * 1024;
const MAX_CHUNK = 32 * 1024 * 1024;
const MAX_SCAN = 64 * 1024 * 1024;

export async function readForward(file: string, after = 0, limit = 40, lineParser: LineParser = parseLine): Promise<{ entries: Entry[]; next: number | null }> {
  const want = pageSize(limit);
  const fh = await open(file, "r");
  try {
    const size = (await fh.stat()).size;
    let pos = Math.min(Math.max(after, 0), size);
    let chunk = CHUNK;
    let scanned = 0;
    const entries: Entry[] = [];
    while (pos < size) {
      const buf = Buffer.alloc(Math.min(chunk, size - pos));
      await fh.read(buf, 0, buf.length, pos);
      scanned += buf.length;
      // Only whole lines are read: a line cut by the end of the chunk is read again with the next one.
      const whole = pos + buf.length >= size ? buf.length : buf.lastIndexOf(10) + 1;
      if (whole <= 0) {
        if (chunk < MAX_CHUNK) chunk *= 2;
        else pos += buf.length; // one line over 32 MB: step past it
        continue;
      }
      for (let from = 0; from < whole; ) {
        const nl = buf.indexOf(10, from);
        const to = nl < 0 || nl >= whole ? whole : nl;
        if (to > from) {
          for (const e of lineParser(buf.toString("utf8", from, to))) entries.push(withUploadImages(Object.assign(e, { at: pos + from })));
        }
        from = to + 1;
        if (entries.length >= want) return { entries, next: pos + from < size ? pos + from : null };
      }
      pos += whole;
      if (scanned >= MAX_SCAN && pos < size) return { entries, next: pos }; // a stretch with nothing to show: carry on from here
    }
    return { entries, next: null };
  } finally {
    await fh.close();
  }
}
