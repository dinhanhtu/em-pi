// Finish detection and de-duplication. Two sources feed one notifier: omp's
// own agent_end hook (exact) and an idle watcher for agents with no hook.

import type { PushPayload } from "./push.ts";

export interface FinishEvent {
  paneId: string | null;
  agent: string;
  project: string;
  summary: string;
  source: "hook" | "idle";
}

export const DEDUPE_MS = 30_000;

export function buildPayload(ev: FinishEvent): PushPayload {
  const verb = ev.source === "hook" ? "finished" : "looks idle";
  return {
    title: `${ev.agent} ${verb} · ${ev.project}`,
    body: ev.summary.slice(0, 140) || "(no output)",
    paneId: ev.paneId,
    tag: `finish-${ev.paneId ?? "none"}`,
  };
}

export class Notifier {
  private readonly last = new Map<string, number>();
  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly onHook: (paneId: string) => void = () => {},
    private readonly now: () => number = Date.now,
  ) {}

  async finish(ev: FinishEvent): Promise<{ sent: number; deduped: boolean }> {
    if (ev.paneId && ev.source === "hook") this.onHook(ev.paneId);
    const key = ev.paneId ?? "none";
    const at = this.now();
    const prev = this.last.get(key);
    if (prev !== undefined && at - prev < DEDUPE_MS) return { sent: 0, deduped: true };
    this.last.set(key, at);
    return { sent: await this.deliver(buildPayload(ev)), deduped: false };
  }
}

interface PaneState {
  hash: string;
  activeSince: number | null;
  lastChange: number;
  covered: boolean;
}

/**
 * Reports a pane as idle once it was active for `minActiveMs` and then stayed
 * unchanged for `quietMs`. A pane the hook already announced is `covered`: its
 * next idle edge is consumed silently so one run never notifies twice.
 */
export class IdleTracker {
  private readonly panes = new Map<string, PaneState>();
  constructor(
    private readonly minActiveMs = 10_000,
    private readonly quietMs = 20_000,
  ) {}

  cover(paneId: string): void {
    const s = this.panes.get(paneId);
    if (s) s.covered = true;
  }

  /** Returns true exactly once per quiet period that ends an active run. */
  observe(paneId: string, hash: string, now: number): boolean {
    const s = this.panes.get(paneId);
    if (!s) {
      this.panes.set(paneId, { hash, activeSince: null, lastChange: now, covered: false });
      return false;
    }
    if (s.hash !== hash) {
      s.hash = hash;
      s.activeSince ??= now;
      s.lastChange = now;
      return false;
    }
    if (s.activeSince === null || now - s.lastChange < this.quietMs) return false;
    const wasLong = s.lastChange - s.activeSince >= this.minActiveMs;
    const announce = wasLong && !s.covered;
    s.activeSince = null;
    s.covered = false;
    return announce;
  }

  forgetExcept(live: Set<string>): void {
    for (const id of this.panes.keys()) if (!live.has(id)) this.panes.delete(id);
  }
}
