// Names for panes: two agents in one project look alike in the list, so a pane can be given a short name of your own.
// Stored on the server so every device shows it. A pane is keyed like a pin (tmux server and pane id), so a name never
// moves to whatever pane takes the number after tmux restarts.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export const MAX_NAME = 40;
export const MAX_PANE_NAMES = 100;

/** The trimmed name; null clears it; undefined when it is not a usable name (not text, too long, or has control characters). */
export function cleanName(v: unknown): string | null | undefined {
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const name = v.trim();
  if (name === "") return null;
  // eslint-disable-next-line no-control-regex
  return name.length <= MAX_NAME && !/[\u0000-\u001f\u007f]/.test(name) ? name : undefined;
}

export class PaneNameStore {
  private names = new Map<string, string>();
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "pane-names.json")) {}

  private load(): Map<string, string> {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const o: unknown = JSON.parse(readFileSync(this.file, "utf8"));
        const rows = typeof o === "object" && o !== null ? Object.entries(o) : [];
        this.names = new Map(rows.filter((r): r is [string, string] => typeof r[1] === "string" && cleanName(r[1]) === r[1]));
      } catch {
        this.names = new Map();
      }
    }
    return this.names;
  }

  nameOf(key: string): string | null {
    return this.load().get(key) ?? null;
  }

  /** Names or clears a pane's name; false when the store is full. Names of panes that are gone (`live` is every pane tmux lists now) are dropped on the way. */
  set(key: string, name: string | null, live: ReadonlySet<string>): boolean {
    const kept = new Map([...this.load()].filter(([k]) => k !== key && live.has(k)));
    if (name !== null) {
      if (kept.size >= MAX_PANE_NAMES) return false;
      kept.set(key, name);
    }
    this.names = kept;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(kept), null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
    return true;
  }
}

let shared: PaneNameStore | null = null;
export const paneNames = (): PaneNameStore => (shared ??= new PaneNameStore());
/** Swaps the shared store (tests, or a different config directory). */
export const usePaneNames = (store: PaneNameStore | null): void => {
  shared = store;
};
