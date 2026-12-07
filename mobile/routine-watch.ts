// Pushes a notification when an `em routine` run fails (an expired login, a broken step) or is stuck (nothing advances it), so an
// overnight failure is not found by opening the Inbox, and when a run the person started by hand (Run now) or answered a question
// of finishes, so they need not watch it. It shares the "Routine questions" switch: all are a routine needing or awaited by the person, and all open the Inbox.

import { isStuck } from "./routine-live.ts";
import { type RoutineRun, listRoutineRuns } from "./routine-runs.ts";
import type { PushPayload } from "./push.ts";

const CHECK_MS = 30_000;

/** One failure is one alert; a retry that fails again has a new `finished` and so alerts again. */
const failureId = (r: RoutineRun) => `${r.routine}/${r.key}/${r.finished ?? r.started}`;

function describeFailure(r: RoutineRun): string {
  const step = r.steps.find((s) => s.status === "failed");
  const why = step?.error ?? r.error;
  // Retry resumes at the failed step, so how much is already done is what decides whether to tap it.
  const done = r.steps.filter((s) => s.status === "done").length;
  const head = step ? `Stopped at ${step.id}${done ? ` after ${done} ${done === 1 ? "step" : "steps"} done` : ""}` : "Run failed";
  return [head, why].filter(Boolean).join(": ");
}

/** Skipped steps are a `when` that was false; a run where every one was skipped did nothing, which the person should hear. */
function describeFinish(r: RoutineRun): string {
  const ran = r.steps.filter((s) => s.status === "done").length;
  const skipped = r.steps.filter((s) => s.status === "skipped").length;
  if (r.steps.length > 0 && ran === 0 && skipped === r.steps.length) return "Finished, but nothing ran: every step was skipped.";
  const took = tookText(r);
  const lists = r.steps.filter((s) => s.status === "done" && s.items !== undefined).map((s) => `${s.id}: ${s.items} ${s.items === 1 ? "item" : "items"}`);
  return `Finished${took ? ` in ${took}` : ""}: ${ran} ${ran === 1 ? "step" : "steps"} done${skipped ? `, ${skipped} skipped` : ""}.${lists.length ? ` ${lists.join(", ")}.` : ""}`;
}

/** Same wording as the card's "took 4m" (web/src/routineLogic.ts); the server and the web build share no code. Nothing under 5 s: an instant run has nothing to say. */
function tookText(r: RoutineRun): string {
  const ms = Date.parse(r.finished ?? "") - Date.parse(r.started);
  if (!(ms >= 5_000)) return "";
  const m = Math.floor(ms / 60_000);
  if (m < 1) return `${Math.round(ms / 1000)}s`;
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
}

/** A result whose CI word is anything but success or still-going (the card's red, web/src/routineLogic.ts resultTone; no code is shared). */
function ciFailed(result: string): boolean {
  const word = /\bCI:\s*([a-z_]+)/i.exec(result)?.[1]?.toLowerCase();
  return word !== undefined && !["success", "in_progress", "queued", "pending"].includes(word);
}

export class RoutineWatch {
  private readonly seen = new Set<string>();
  private primed = false;
  /** Stuck runs seen once; the lock is taken a moment after a tick starts, so a run is announced when the next look still finds it stuck. */
  private readonly maybeStuck = new Set<string>();

  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly runs: () => RoutineRun[] = listRoutineRuns,
      ) {}

  /** The first check only remembers what already failed: a restart (every deploy) must not replay old failures. */
  async check(): Promise<number> {
    let sent = 0;
    for (const r of this.runs()) {
      if (r.status === "done" && (r.manual || r.asked)) {
        sent += await this.announceFinish(r);
        continue;
      }
      if (r.status !== "failed") continue;
      const id = failureId(r);
      if (this.seen.has(id)) continue;
      this.seen.add(id);
      if (!this.primed) continue;
      await this.deliver({
        title: `Routine failed: ${r.routine}`.slice(0, 200),
        body: describeFailure(r).slice(0, 400),
        paneId: null,
        view: "inbox",
        tag: `routine-fail-${r.routine}`,
        kind: "gate",
        routine: r.routine,
        actions: [{ action: "routine:retry", title: "Retry" }],
      });
      sent++;
    }
    sent += await this.announceStuck();
    this.primed = true;
    return sent;
  }

  private async announceFinish(r: RoutineRun): Promise<number> {
    const id = `${r.routine}/${r.key}/done/${r.finished ?? r.started}`;
    if (this.seen.has(id)) return 0;
    this.seen.add(id);
    if (!this.primed) return 0;
    await this.deliver({
      // A red build on a pass the person approved is the one thing in a finish that needs them, so it is on the lock screen, not under the body.
      title: `Routine finished${r.asked && r.result && ciFailed(r.result) ? ", CI failed" : ""}: ${r.routine}`.slice(0, 200),
      body: [describeFinish(r), r.asked ? (r.result ?? "") : ""].filter(Boolean).join("\n").slice(0, 400),
      paneId: null,
      view: "inbox",
      tag: `routine-done-${r.routine}`,
      kind: "gate",
      routine: r.routine,
    });
    return 1;
  }

  private async announceStuck(): Promise<number> {
    let sent = 0;
    const now = new Set<string>();
    for (const r of this.runs()) {
      if (!isStuck(r)) continue;
      const id = `${r.routine}/${r.key}/stuck`;
      now.add(id);
      if (!this.primed) {
        this.seen.add(id);
        continue;
      }
      if (this.seen.has(id) || !this.maybeStuck.has(id)) continue;
      this.seen.add(id);
      await this.deliver({
        title: `Routine stuck: ${r.routine}`.slice(0, 200),
        body: (r.current ? `Stopped without finishing ${r.current.step}: nothing is running it.` : "Nothing has picked this run up for a while.").slice(0, 400),
        paneId: null,
        view: "inbox",
        tag: `routine-stuck-${r.routine}`,
        kind: "gate",
        routine: r.routine,
      });
      sent++;
    }
    this.maybeStuck.clear();
    for (const id of now) this.maybeStuck.add(id);
    return sent;
  }

  start(everyMs = CHECK_MS): void {
    setInterval(
      () => void this.check().catch((err: Error) => console.warn(`routine check failed: ${err.message}`)),
      everyMs,
    ).unref();
  }
}
