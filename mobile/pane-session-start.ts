// When the session a pane runs began, for the pane list's "task 2h 10m". The start of a log never changes, so each file is
// read once (its first lines only, in the background) and the answer cached for good; null until that read is done.

import { open } from "node:fs/promises";

const HEAD = 64 * 1024;
const LINES = 60;

/** The first timestamp a run of log lines carries: omp's `timestamp`, Claude's, or agy's `created_at`; null when none. */
export function firstTimestamp(text: string): number | null {
  const lines = text.split("\n");
  for (let i = 0; i < Math.min(lines.length, LINES); i++) {
    const line = lines[i]!;
    if (!line.includes("timestamp") && !line.includes("created_at")) continue;
    try {
      const o = JSON.parse(line) as Record<string, any>;
      const raw = o.timestamp ?? o.created_at ?? o.snapshot?.timestamp;
      const at = typeof raw === "string" ? Date.parse(raw) : typeof raw === "number" ? raw : NaN;
      if (Number.isFinite(at) && at > 0) return at;
    } catch {
      // a line cut off at the end of the chunk
    }
  }
  return null;
}

const starts = new Map<string, { at: number | null; asked: boolean }>();

export function sessionStartCached(file: string | null): number | null {
  if (!file) return null;
  let hit = starts.get(file);
  if (!hit) starts.set(file, (hit = { at: null, asked: false }));
  if (!hit.asked) {
    hit.asked = true;
    const entry = hit;
    open(file, "r")
      .then(async (fh) => {
        try {
          const buf = Buffer.allocUnsafe(HEAD);
          const { bytesRead } = await fh.read(buf, 0, HEAD, 0);
          entry.at = firstTimestamp(buf.subarray(0, bytesRead).toString("utf8"));
        } finally {
          await fh.close();
        }
      })
      .catch(() => {
        entry.asked = false; // the log is not there yet: ask again on a later poll
      });
  }
  return hit.at;
}
