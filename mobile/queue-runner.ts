// Sends queued messages. A message goes out only when its time has come AND the agent has been idle for a few seconds: never
// over a question or an approval (that would answer it), and never into a run that is still going. One message per pane per
// tick, so two queued for the same pane go out one after the other, each once the agent is idle again.

import { basename } from "node:path";
import { paneKey } from "./pane-pins.ts";
import type { PushPayload } from "./push.ts";
import type { PaneStatus } from "./status.ts";
import { STALE_MS, lineOf, type Queued, type QueueStore } from "./queued.ts";
import type { PaneInfo } from "./panes.ts";

const summary = (row: Queued, note = ""): string => `${row.files?.length ? `[${row.files.length} 📎] ` : ""}${row.text} ${note}`.trim();

/** Idle for this long before sending, so a pause between two tool calls is not mistaken for the end of a run. */
export const SETTLE_MS = 8_000;

export interface RunnerDeps {
  panes: () => Promise<PaneInfo[]>;
  probe: (paneId: string) => Promise<{ status: PaneStatus; agent: string | null } | null>;
  send: (paneId: string, text: string) => Promise<boolean>;
  tell: (p: PushPayload) => Promise<unknown>;
}

export class QueueRunner {
  private readonly idleSince = new Map<string, number>();

  constructor(private readonly store: QueueStore, private readonly deps: RunnerDeps) {}

  private async report(row: Queued, ok: boolean, reason = "", note = ""): Promise<void> {
    const project = basename(row.cwd);
    await this.deps.tell({
      title: ok ? `Sent your queued message · ${project}` : `Could not send your queued message · ${project}`,
      body: (ok ? summary(row, note) : `${reason} ${summary(row)}`).slice(0, 140),
      paneId: ok ? row.paneId : null,
      tag: `queued-${row.id}`,
      kind: "finish",
    });
  }

  async tick(now = Date.now()): Promise<void> {
    const due = this.store.list().filter((r) => now >= r.notBefore);
    if (due.length === 0) return;
    const panes = await this.deps.panes();
    const served = new Set<string>();
    for (const row of due) {
      if (served.has(row.paneId)) continue;
      const pane = panes.find((p) => p.paneId === row.paneId);
      if (now - row.notBefore > STALE_MS || !pane || paneKey(pane) !== row.key || pane.cwd !== row.cwd) {
        this.store.remove(row.id);
        this.idleSince.delete(row.id);
        await this.report(row, false, pane && paneKey(pane) === row.key && pane.cwd === row.cwd ? "The agent never went idle." : "The pane is gone.");
        continue;
      }
      const seen = await this.deps.probe(row.paneId);
      if (seen && seen.agent !== row.agent) {
        this.store.remove(row.id);
        this.idleSince.delete(row.id);
        await this.report(row, false, "The pane now runs something else.");
        continue;
      }
      if (seen?.status !== "idle") {
        this.idleSince.delete(row.id);
        continue;
      }
      const since = this.idleSince.get(row.id) ?? now;
      this.idleSince.set(row.id, since);
      if (now - since < SETTLE_MS) continue;
      served.add(row.paneId);
      this.store.remove(row.id);
      this.idleSince.delete(row.id);
      const { line, missing } = lineOf(row);
      const ok = await this.deps.send(row.paneId, line).catch(() => false);
      await this.report(row, ok, "Delivery failed.", missing ? `(${missing} picture${missing === 1 ? " was" : "s were"} gone)` : "");
      for (const other of due) this.idleSince.delete(other.id); // the next one waits for the agent to be idle again
    }
  }
}
