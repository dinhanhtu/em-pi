// When each pane's process started, for the "up 3d 4h" on a Panes card. A process never starts twice, so a pid is read once (one `ps`
// for all new ones) and the answer kept until no pane has that pid any more.

import { $ } from "bun";

/** `ps` elapsed time, "[[dd-]hh:]mm:ss", in milliseconds; null when it is not that shape. */
export function parseElapsed(text: string): number | null {
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(text.trim());
  if (!m) return null;
  const [, d, h, mi, s] = m;
  return (((Number(d ?? 0) * 24 + Number(h ?? 0)) * 60 + Number(mi)) * 60 + Number(s)) * 1000;
}

/** How long each of these processes has run, in ms; a pid `ps` does not know is left out. */
export async function elapsedOf(pids: number[]): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const res = await $`ps -o pid=,etime= -p ${pids.join(",")}`.nothrow().quiet();
  for (const line of res.stdout.toString("utf8").split("\n")) {
    const [pid, etime] = line.trim().split(/\s+/);
    const ms = etime ? parseElapsed(etime) : null;
    if (pid && ms !== null) out.set(Number(pid), ms);
  }
  return out;
}

export interface PaneStarts {
  /** Reads the start of every pid not seen before and forgets the pids no pane has now. */
  refresh(pids: number[], now: number): Promise<void>;
  /** When the process started (epoch ms); null when unknown (not a local process, or `ps` could not tell). */
  of(pid: number): number | null;
}

export function makePaneStarts(read: (pids: number[]) => Promise<Map<number, number>> = elapsedOf): PaneStarts {
  const known = new Map<number, number | null>();
  return {
    async refresh(pids, now) {
      const live = new Set(pids);
      for (const pid of known.keys()) if (!live.has(pid)) known.delete(pid);
      const fresh = [...live].filter((pid) => pid > 0 && !known.has(pid));
      if (fresh.length === 0) return;
      const elapsed = await read(fresh);
      for (const pid of fresh) {
        const ms = elapsed.get(pid);
        known.set(pid, ms === undefined ? null : now - ms);
      }
    },
    of: (pid) => known.get(pid) ?? null,
  };
}

let shared: PaneStarts | null = null;
export const paneStarts = (): PaneStarts => (shared ??= makePaneStarts());
