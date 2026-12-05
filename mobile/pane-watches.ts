// Panes you asked to be told about once their current run ends ("Notify when done"). A watch has the same shape as a mute
// (a pane id and an expiry), so the same store holds it, and using one up is unmuting it. It lapses after 12 hours because
// pane ids start again from %0 when tmux restarts, so a watch must not wait for whatever pane takes the number.

import { join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import { PaneMuteStore } from "./pane-mutes.ts";

export const WATCH_MINUTES = 720;

let shared: PaneMuteStore | null = null;
export const paneWatches = (): PaneMuteStore => (shared ??= new PaneMuteStore(join(CONFIG_DIR, "pane-watches.json")));

/** Uses the watch on a pane up: true when there was one, so a run is announced once. */
export function takeWatch(paneId: string, store: PaneMuteStore = paneWatches()): boolean {
  if (store.mutedUntil(paneId) === null) return false;
  store.set(paneId, 0);
  return true;
}
