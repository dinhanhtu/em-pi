// Warns when an omp run is going but has written nothing to its log for a while: a build or test that never returns, a
// hung command. A tool that is merely slow looks the same, so this is a "go and look", sent once per stretch of quiet and
// only to devices that turned it on (off by default). The log is the clock: the screen ticks even when nothing happens.

import { basename } from "node:path";
import { statSync } from "node:fs";
import { captureTarget, resolveOmpTargets } from "./detect.ts";
import { ompTurn } from "./omp-turn.ts";
import { sessionForPane } from "./pane-session.ts";
import { paneStatus } from "./pane-status.ts";
import type { PushPayload } from "./push.ts";
import { stripComposer } from "./composer.ts";
import { listPanes } from "./panes.ts";

export const STALL_MS = 15 * 60_000;
const CHECK_MS = 60_000;

export interface Quiet {
  paneId: string;
  project: string;
  quietMs: number;
  /** The log's last write: what makes one stretch of quiet different from the next. */
  mtime: number;
}

/** Pure: how long a log that is in the middle of a turn has been quiet, or null when it is not mid-turn or has not been quiet that long. */
export function quietFor(file: string, now: number, afterMs = STALL_MS): number | null {
  try {
    const mtime = statSync(file).mtimeMs;
    // ompTurn calls a turn quiet for 30 minutes a crash's leftover; read with the clock at the last write so this sees those too.
    if (ompTurn(file, mtime) !== "running") return null;
    return now - mtime >= afterMs ? now - mtime : null;
  } catch {
    return null;
  }
}

/** The omp panes that are mid-run and quiet, and not waiting on you (that has its own alert). */
export async function quietPanes(now = Date.now(), afterMs = STALL_MS): Promise<Quiet[]> {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const out: Quiet[] = [];
  for (const pane of panes) {
    const target = targets.get(pane.paneId);
    if (!target) continue;
    const file = (await sessionForPane(pane, target))?.file;
    const quietMs = file ? quietFor(file, now, afterMs) : null;
    if (!file || quietMs === null) continue;
    if (paneStatus("omp", stripComposer(await captureTarget(target, 20)), true, file) === "attention") continue;
    out.push({ paneId: pane.paneId, project: basename(pane.cwd), quietMs, mtime: statSync(file).mtimeMs });
  }
  return out;
}

export function stalledPayload(q: Quiet): PushPayload {
  const min = Math.round(q.quietMs / 60_000);
  return { title: `${q.project} · omp quiet for ${min} min`, body: "Mid-run, but nothing written to its log. A command may be stuck: open it to look.", paneId: q.paneId, tag: `stalled-${q.paneId}`, kind: "stalled" };
}

export class StallWatch {
  private readonly told = new Map<string, number>();

  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    /** Whether any device asked for these: nothing is read while none did. */
    private readonly wanted: () => boolean,
    private readonly gather: (now: number) => Promise<Quiet[]> = quietPanes,
    private readonly now: () => number = Date.now,
  ) {}

  /** One check: a push for each pane that has newly gone quiet mid-run; how many. */
  async check(): Promise<number> {
    if (!this.wanted()) return 0;
    const quiet = await this.gather(this.now());
    const live = new Set(quiet.map((q) => q.paneId));
    for (const id of this.told.keys()) if (!live.has(id)) this.told.delete(id); // it spoke or ended: the next quiet is news again
    let sent = 0;
    for (const q of quiet) {
      if (this.told.get(q.paneId) === q.mtime) continue;
      this.told.set(q.paneId, q.mtime); // remembered before sending, so a failure cannot repeat it every minute
      await this.deliver(stalledPayload(q));
      sent++;
    }
    return sent;
  }

  start(everyMs = CHECK_MS): void {
    setInterval(() => void this.check().catch((err: Error) => console.warn(`stall check failed: ${err.message}`)), everyMs).unref();
  }
}
