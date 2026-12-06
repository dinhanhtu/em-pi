// Finish detection and de-duplication. Two sources feed one notifier: omp's
// own agent_end hook (exact) and an idle watcher for agents with no hook.

import type { Approval } from "./approval.ts";
import type { PushAction, PushPayload } from "./push.ts";

export interface FinishEvent {
  paneId: string | null;
  agent: string;
  project: string;
  summary: string;
  source: "hook" | "idle";
}

export interface WaitEvent {
  paneId: string;
  agent: string;
  project: string;
  question: string; // what the agent is asking, with its choices when it has them
  yesNo?: boolean; // a bare y or n answers it: the notification then carries Yes and No buttons
  approval?: Approval; // an "Allow tool" dialog: the notification names the tool and carries Approve and Deny buttons
  form?: boolean; // an ask form is open: it is answered with its own card, so no reply box
}

export const DEDUPE_MS = 30_000;

/** A box to type a reply into (on an approval, the reply denies the call and steers the agent). */
const REPLY: PushAction = { action: "reply", title: "Reply", type: "text", placeholder: "Message the agent" };

/** `asked`: the pane was watched on request, so the push carries no kind and no device setting can hold it back. */
export function buildPayload(ev: FinishEvent, asked = false): PushPayload {
  const verb = ev.source === "hook" ? "finished" : "looks idle";
  return {
    title: `${ev.agent} ${verb} · ${ev.project}`,
    body: ev.summary.slice(0, 140) || "(no output)",
    paneId: ev.paneId,
    tag: `finish-${ev.paneId ?? "none"}`,
    ...(!asked && { kind: ev.source === "hook" ? ("finish" as const) : ("idle" as const) }),
    ...(ev.paneId && { actions: [REPLY] }),
  };
}

/** One notification stands for a pane's finish and its question: the same tag makes the phone replace the older one. */
export function buildWaitPayload(ev: WaitEvent): PushPayload {
  if (ev.approval) {
    return {
      title: ev.approval.kind !== "tool" ? `${ev.agent} asks: ${ev.approval.question} · ${ev.project}` : `${ev.agent} wants to use ${ev.approval.tool} · ${ev.project}`,
      body: ev.approval.detail.replace(/\s*\n\s*/g, " · ").slice(0, 140) || "(approval needed)",
      paneId: ev.paneId,
      tag: `finish-${ev.paneId}`,
      kind: "needs",
      actions: [{ action: "approve", title: "Approve" }, { action: "deny", title: "Deny" }, ...(ev.approval.kind === "numbered" || ev.approval.kind === "buttons" ? [] : [REPLY])], // only omp can steer while denying
      approvalId: ev.approval.id,
    };
  }
  return {
    title: `${ev.agent} needs you · ${ev.project}`,
    body: ev.question.slice(0, 140) || "(waiting for input)",
    paneId: ev.paneId,
    tag: `finish-${ev.paneId}`,
    kind: "needs",
    ...(!ev.form && { actions: [...(ev.yesNo ? [{ action: "yes", title: "Yes" }, { action: "no", title: "No" }] : []), REPLY] }),
  };
}

export class Notifier {
  private readonly last = new Map<string, number>();
  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly onHook: (paneId: string) => void = () => {},
    private readonly now: () => number = Date.now,
    private readonly muted: (paneId: string) => boolean = () => false,
    private readonly takeWatch: (paneId: string) => boolean = () => false,
    /** Told of a notification a mute held back, so it can still be looked up afterwards. */
    private readonly onMuted: (p: PushPayload) => void = () => {},
  ) {}

  async finish(ev: FinishEvent): Promise<{ sent: number; deduped: boolean }> {
    if (ev.paneId && ev.source === "hook") this.onHook(ev.paneId);
    const key = ev.paneId ?? "none";
    const at = this.now();
    // A watch is an explicit request, so it beats a mute, the dedupe window and the device's "finished" setting.
    if (ev.paneId && this.takeWatch(ev.paneId)) {
      this.last.set(key, at);
      return { sent: await this.deliver(buildPayload(ev, true)), deduped: false };
    }
    if (ev.paneId && this.muted(ev.paneId)) {
      this.onMuted(buildPayload(ev));
      return { sent: 0, deduped: false };
    }
    const prev = this.last.get(key);
    if (prev !== undefined && at - prev < DEDUPE_MS) return { sent: 0, deduped: true };
    this.last.set(key, at);
    return { sent: await this.deliver(buildPayload(ev)), deduped: false };
  }

  /** A pane is waiting on you. Covers the pane so its quiet period is not also announced as "looks idle". */
  async needsYou(ev: WaitEvent): Promise<{ sent: number; deduped: boolean }> {
    this.onHook(ev.paneId);
    // Each approval is its own question: one agent run can need several within the dedupe window.
    const key = `wait:${ev.paneId}:${ev.approval?.id ?? ""}`;
    const at = this.now();
    const prev = this.last.get(key);
    if (prev !== undefined && at - prev < DEDUPE_MS) return { sent: 0, deduped: true };
    this.last.set(key, at);
    return { sent: await this.deliver(buildWaitPayload(ev)), deduped: false };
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

interface WaitState {
  hash: string;
  since: number;
  fired: boolean;
}

/**
 * Reports a pane once per stretch of waiting on you: the screen shows a question (or an ask form is open) and has stayed
 * unchanged for `settleMs`, so a question scrolling past in busy output does not count. The stretch ends when the question goes.
 */
export class WaitTracker {
  private readonly panes = new Map<string, WaitState>();
  constructor(private readonly settleMs = 6_000) {}

  /** `settleMs` overrides the wait for a question that is certainly one (a parsed approval dialog), which needs only to be seen twice. */
  observe(paneId: string, hash: string, asking: boolean, now: number, settleMs = this.settleMs): boolean {
    let s = this.panes.get(paneId);
    // A question already on screen when watching starts is not news: only ones that appear afterwards are announced.
    if (!s) this.panes.set(paneId, (s = { hash, since: now, fired: asking }));
    if (!asking) {
      Object.assign(s, { hash, since: now, fired: false });
      return false;
    }
    if (s.hash !== hash) {
      Object.assign(s, { hash, since: now });
      return false;
    }
    if (s.fired || now - s.since < settleMs) return false;
    s.fired = true;
    return true;
  }

  forgetExcept(live: Set<string>): void {
    for (const id of this.panes.keys()) if (!live.has(id)) this.panes.delete(id);
  }
}
