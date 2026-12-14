// Pinned panes: the ones you keep at the top of the pane list. Stored on the server so every device sees the same order.
// A pane is named by its tmux server and pane id: ids start again from %0 when tmux restarts, and a pin must not move to
// whatever pane takes the number.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { PaneInfo } from "./panes.ts";

export const MAX_PANE_PINS = 50;

interface Row {
  key: string;
  pinnedAt: number;
}

export const paneKey = (p: Pick<PaneInfo, "server" | "paneId">): string => `${p.server}${p.paneId}`;

export class PanePinStore {
  private rows: Row[] = [];
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "pane-pins.json")) {}

  private load(): Row[] {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const parsed = JSON.parse(readFileSync(this.file, "utf8")) as Row[];
        this.rows = Array.isArray(parsed) ? parsed.filter((r) => typeof r?.key === "string" && Number.isFinite(r.pinnedAt)) : [];
      } catch {
        this.rows = [];
      }
    }
    return this.rows;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.rows, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  /** When the pane was pinned, or null when it is not. */
  pinnedAt(key: string): number | null {
    return this.load().find((r) => r.key === key)?.pinnedAt ?? null;
  }

  /**
   * Pins or unpins a pane. Pinning again keeps the first time, so the order does not change; false when the store is full.
   * Pins of panes that are gone (`live` is every pane tmux lists now) are dropped on the way.
   */
  set(key: string, pinned: boolean, live: ReadonlySet<string>, now = Date.now()): boolean {
    const rows = this.load();
    const kept = rows.filter((r) => r.key !== key && live.has(r.key));
    if (pinned) {
      if (kept.length >= MAX_PANE_PINS) return false;
      kept.push({ key, pinnedAt: rows.find((r) => r.key === key)?.pinnedAt ?? now });
    }
    this.rows = kept;
    this.save();
    return true;
  }
}

let shared: PanePinStore | null = null;
export const panePins = (): PanePinStore => (shared ??= new PanePinStore());
/** Swaps the shared store (tests, or a different config directory). */
export const usePanePins = (store: PanePinStore | null): void => {
  shared = store;
};
