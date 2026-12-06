// Pushes a notification when an `em routine` run fails (an expired login, a broken step), so an overnight
// failure is not found by opening the Inbox. It shares the "Routine questions" switch: both are a routine
// needing the person, and both open the Inbox.

import { type RoutineRun, listRoutineRuns } from "./routine-runs.ts";
import type { PushPayload } from "./push.ts";

const CHECK_MS = 30_000;

/** One failure is one alert; a retry that fails again has a new `finished` and so alerts again. */
const failureId = (r: RoutineRun) => `${r.routine}/${r.key}/${r.finished ?? r.started}`;

function describeFailure(r: RoutineRun): string {
  const step = r.steps.find((s) => s.status === "failed");
  const why = step?.error ?? r.error;
  return [step ? `Stopped at ${step.id}` : "Run failed", why].filter(Boolean).join(": ");
}

export class RoutineWatch {
  private readonly seen = new Set<string>();
  private primed = false;

  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly runs: () => RoutineRun[] = listRoutineRuns,
  ) {}

  /** The first check only remembers what already failed: a restart (every deploy) must not replay old failures. */
  async check(): Promise<number> {
    let sent = 0;
    for (const r of this.runs()) {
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
    this.primed = true;
    return sent;
  }

  start(everyMs = CHECK_MS): void {
    setInterval(
      () => void this.check().catch((err: Error) => console.warn(`routine check failed: ${err.message}`)),
      everyMs,
    ).unref();
  }
}
