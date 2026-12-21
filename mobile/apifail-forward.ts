// When the dashboard reports a failed request (an `apifail` usage event), pass a short note to the em-pi agent pane so an
// agent sees it and can look into it. A failed request only carries its endpoint label (method + path + status, ids already
// stripped by the client), never a payload, so the note names endpoints and nothing more. One outage makes the same apifail
// many times, so it is de-duplicated per endpoint and the pane-walk is rate-capped; a batch becomes at most one short note.

import { replyTo } from "./reply-routes.ts";
import { paneSnapshot } from "./snapshot.ts";
import type { UsageEvent } from "./usage.ts";

const COOLDOWN_MS = 30 * 60_000; // the same endpoint is reported at most once this often
const ATTEMPT_GAP_MS = 60_000; // and the panes are walked at most this often, whatever comes in
const MAX_LABELS = 5; // a note names at most this many endpoints, so it stays short
const TARGET_FOLDER = "em-pi";
const GATEWAY = new Set([502, 503, 504, 521, 522, 523, 524, 530]); // the backend was down or restarting (530: Cloudflare's tunnel has no connection), not a route whose handler failed

const folderOf = (cwd: string): string => cwd.split("/").filter(Boolean).pop() ?? "";

/** A failed request worth waking an agent: a 5xx the handler itself returned. A 4xx is the caller's (not found, conflict, stale
 *  sign-in), and 502-504 is the tunnel's own page while the dashboard restarts (`Dashboard unreachable 502`) — neither is a bug.
 *  The status is the label's last token, set by the client's apiLabel/Outage. */
export function reportable(label: string): boolean {
  const status = Number(label.split(" ").pop());
  return status >= 500 && status < 600 && !GATEWAY.has(status);
}

export function forwardMessage(labels: readonly string[]): string {
  const what = labels.length === 1 ? "a failed request" : "failed requests";
  return `The em-pi dashboard reported ${what}: ${labels.join(", ")}. Please check why and fix it.`;
}

export interface ForwardDeps {
  now: () => number;
  panes: () => Promise<Array<{ paneId: string; cwd: string; agent: string | null }>>;
  send: (paneId: string, text: string) => Promise<{ ok: boolean }>;
}

const real: ForwardDeps = {
  now: Date.now,
  panes: async () => (await paneSnapshot()).map((p) => ({ paneId: p.paneId, cwd: p.cwd, agent: p.agent })),
  send: async (paneId, text) => ({ ok: (await replyTo(paneId, text)).ok }),
};

export class ApifailForward {
  private readonly sentAt = new Map<string, number>();
  private lastAttempt = Number.NEGATIVE_INFINITY; // the first batch is never gated by the attempt cap
  constructor(private readonly deps: ForwardDeps = real) {}

  /** The distinct apifail endpoints in a batch still past their per-endpoint cooldown, capped for a short note. Pure. */
  freshLabels(events: readonly UsageEvent[], now: number): string[] {
    const out: string[] = [];
    for (const e of events) {
      if (e.k !== "apifail" || !e.l || !reportable(e.l)) continue;
      if (now - (this.sentAt.get(e.l) ?? Number.NEGATIVE_INFINITY) < COOLDOWN_MS) continue;
      if (!out.includes(e.l)) out.push(e.l);
      if (out.length >= MAX_LABELS) break;
    }
    return out;
  }

  /** Forward the fresh apifail endpoints of a batch to the em-pi agent pane. Never throws; a forward problem is not the poster's. */
  async note(events: readonly UsageEvent[]): Promise<void> {
    const now = this.deps.now();
    if (now - this.lastAttempt < ATTEMPT_GAP_MS) return;
    const labels = this.freshLabels(events, now);
    if (labels.length === 0) return;
    this.lastAttempt = now;
    const pane = (await this.deps.panes()).find((p) => p.agent !== null && folderOf(p.cwd) === TARGET_FOLDER);
    if (!pane) return; // no em-pi agent to tell; the failure still sits in the usage log
    // The cooldown is set only on a sent note, so a pane that was busy (approval or form waiting) is retried next batch.
    if ((await this.deps.send(pane.paneId, forwardMessage(labels))).ok) for (const l of labels) this.sentAt.set(l, now);
  }
}

let shared: ApifailForward | null = null;
export const apifailForward = (): ApifailForward => (shared ??= new ApifailForward());
