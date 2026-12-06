// Muted panes: the ones whose "finished" and "looks idle" notifications are held back for a while. Questions and approvals
// still come through, since those are an agent waiting on you. Stored on the server so every device agrees. Pane ids start
// again from %0 when tmux restarts, so a mute always ends on its own (at most 8 hours) and cannot outlive its pane for long.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export const MUTE_MINUTES = [60, 480] as const;

export class PaneMuteStore {
  private until = new Map<string, number>();
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "pane-mutes.json")) {}

  private load(): Map<string, number> {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const parsed = JSON.parse(readFileSync(this.file, "utf8")) as Record<string, unknown>;
        for (const [id, t] of Object.entries(parsed)) if (typeof t === "number" && Number.isFinite(t)) this.until.set(id, t);
      } catch {
        this.until = new Map();
      }
    }
    return this.until;
  }

  /** When the mute on this pane ends, or null when it is not muted. */
  mutedUntil(paneId: string, now = Date.now()): number | null {
    const t = this.load().get(paneId);
    return t !== undefined && t > now ? t : null;
  }

  /** The panes with an unexpired entry. */
  active(now = Date.now()): string[] {
    return [...this.load()].filter(([, t]) => t > now).map(([id]) => id);
  }

  /** Mutes a pane for `minutes`, or unmutes it with 0. Mutes that have ended are dropped on the way. */
  set(paneId: string, minutes: number, now = Date.now()): void {
    const rows = this.load();
    for (const [id, t] of rows) if (t <= now) rows.delete(id);
    if (minutes > 0) rows.set(paneId, now + minutes * 60_000);
    else rows.delete(paneId);
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(rows)), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

let shared: PaneMuteStore | null = null;
export const paneMutes = (): PaneMuteStore => (shared ??= new PaneMuteStore());
