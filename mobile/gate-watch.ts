// Polls the gates directory every 3 s and delivers a push notification for each newly seen open gate.
// Gates created more than 24 h ago are not announced on startup (server restart should not re-send old ones).
// Once a gate is announced it is remembered in memory; it will not fire again even if it stays open.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type GateFile, gatesDir, parseGateFile } from "./gates.ts";
import type { PushAction, PushPayload } from "./push.ts";

const CHECK_MS = 3_000;
const REANNOUNCE_H = 24;
const MAX_BUTTONS = 3;

/** A question with one choice among up to three options is answered from the notification itself; more, or several choices, opens the Inbox. */
export function gateActions(g: Pick<GateFile, "options" | "multi">): PushAction[] {
  if (g.multi || g.options.length < 1 || g.options.length > MAX_BUTTONS) return [];
  return g.options.map((o) => ({ action: `gate:${o.id}`, title: o.label.slice(0, 30) }));
}

export class GateWatch {
  private readonly announced = new Set<string>();

  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly dir: () => string = gatesDir,
    private readonly now: () => number = Date.now,
  ) {}

  /** One check: delivers a push for each newly seen open gate; returns how many were sent. */
  async check(): Promise<number> {
    const dir = this.dir();
    if (!existsSync(dir)) return 0;

    let sent = 0;
    const cutoff = this.now() - REANNOUNCE_H * 3_600_000;
    let names: string[];
    try {
      names = readdirSync(dir);
    } catch {
      return 0;
    }

    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      if (this.announced.has(id)) continue;

      let raw: string;
      try {
        raw = readFileSync(join(dir, name), "utf8");
      } catch {
        continue;
      }
      const g = parseGateFile(raw, id);
      if (!g) continue;

      // Always mark seen so we don't re-announce answered/expired gates after a status change.
      this.announced.add(id);

      if (g.status !== "open") continue;

      // Skip gates that were created before the cutoff (server restart: don't re-notify about old gates).
      const created = new Date(g.created).getTime();
      if (!Number.isNaN(created) && created < cutoff) continue;

      // Skip if already past expiry.
      if (g.expires) {
        const exp = new Date(g.expires).getTime();
        if (!Number.isNaN(exp) && this.now() >= exp) continue;
      }

      const bodyLine = g.body.split("\n")[0]?.trim();
      const body = bodyLine || (g.options.length > 0 ? `${g.options.length} options` : "");
      await this.deliver({
        title: g.title.slice(0, 200),
        body: body.slice(0, 400),
        paneId: null,
        view: "inbox",
        tag: `gate-${id}`,
        kind: "gate",
        gateId: id,
        ...(gateActions(g).length > 0 && { actions: gateActions(g) }),
      });
      sent++;
    }
    return sent;
  }

  start(everyMs = CHECK_MS): void {
    setInterval(
      () => void this.check().catch((err: Error) => console.warn(`gate check failed: ${err.message}`)),
      everyMs,
    ).unref();
  }
}
