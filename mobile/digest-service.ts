// Keeps the daily-summary settings in ~/.config/em-pi/digest.json and sends the summary when its time comes.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import { autopilotLog } from "./autopilot.ts";
import { budgetPayload, routineBudgetPayload, routinesOverBudget, defaultDigest, digestDue, digestPayload, hasActivity, localDay, overBudget, parseDigestInput, type AutopilotDay, type DigestSettings, type RoutineDay } from "./digest.ts";
import { refreshStats } from "./stats.ts";
import { routineSpend } from "./routine-spend-scan.ts";
import { localMinutes, minutes } from "./push-prefs.ts";
import type { PushPayload } from "./push.ts";
import { buildSummary, type AgentTotal } from "./stats-summary.ts";

/** Autopilot's answers and left questions on the local day, from its log. */
function autopilotDay(tz: string, now: number): AutopilotDay {
  const day = localDay(tz, now);
  const today = autopilotLog().recent(500).filter((e) => localDay(tz, e.at) === day);
  return { answered: today.filter((e) => e.action === "answered").length, left: today.filter((e) => e.action === "left").length, resolved: today.filter((e) => e.action === "resolved").length };
}

/** What each routine's agents cost today; a stats database that cannot be read leaves the line out. */
function routinesToday(): RoutineDay[] {
  try {
    return routineSpend("today");
  } catch {
    return [];
  }
}

const BUDGET_CHECK_MS = 10 * 60_000; // each check refreshes omp's stats, so it is not done every minute

export class Digest {
  private budgetCheckedAt = 0;
  private routineCheckedAt = 0;

  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly summary: () => Promise<AgentTotal[]> = () => buildSummary("today"),
    private readonly file = join(CONFIG_DIR, "digest.json"),
    private readonly now: () => number = Date.now,
    private readonly autopilotToday: (tz: string, now: number) => AutopilotDay = autopilotDay,
    private readonly routines: () => RoutineDay[] = routinesToday,
  ) {}

  get(): DigestSettings {
    try {
      return { ...defaultDigest(), ...(JSON.parse(readFileSync(this.file, "utf8")) as Partial<DigestSettings>) };
    } catch {
      return defaultDigest();
    }
  }

  /** Saves what the user chose. Turning it on (or moving the time) after the time has passed today starts tomorrow rather than sending at once. */
  save(input: NonNullable<ReturnType<typeof parseDigestInput>>): DigestSettings {
    const at = this.now();
    const passed = localMinutes(input.tz, at) >= minutes(input.time);
    const next: DigestSettings = { ...input, lastSent: input.enabled && passed ? localDay(input.tz, at) : null, budgetDay: this.get().budgetDay, routineBudget: input.routineBudget === undefined ? this.get().routineBudget : input.routineBudget, routineWarned: this.get().routineWarned };
    if (input.budget !== this.get().budget) next.budgetDay = null; // a new limit is checked afresh, even if the old one was passed today
    if (next.routineBudget !== this.get().routineBudget) next.routineWarned = {}; // a new limit is checked afresh
    this.budgetCheckedAt = 0;
    this.routineCheckedAt = 0;
    this.write(next);
    return next;
  }

  private write(s: DigestSettings): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(s, null, 2), { mode: 0o600 });
    chmodSync(this.file, 0o600);
  }

  /** Sends today's summary now, whatever the settings say; how many devices and app streams it reached. */
  async sendNow(): Promise<number> {
    return this.deliver(digestPayload(await this.summary(), this.autopilotToday(this.get().tz, this.now()), this.routines()));
  }

  /** Called every minute: sends the summary once its time has come. A day with no agent activity sends nothing. */
  async tick(): Promise<boolean> {
    const s = this.get();
    await this.checkBudget(s);
    await this.checkRoutineBudget(this.get());
    if (!digestDue(s, this.now())) return false;
    this.save({ enabled: s.enabled, time: s.time, tz: s.tz, budget: s.budget }); // marks today as done before the slow part
    const totals = await this.summary().catch(() => null);
    if (!totals || !hasActivity(totals)) return false;
    await this.deliver(digestPayload(totals, this.autopilotToday(s.tz, this.now()), this.routines()));
    return true;
  }

  /** Warns once a day, the first time the day's cost passes the budget. */
  private async checkBudget(s: DigestSettings): Promise<void> {
    const at = this.now();
    if (s.budget === null || s.budgetDay === localDay(s.tz, at) || at - this.budgetCheckedAt < BUDGET_CHECK_MS) return;
    this.budgetCheckedAt = at;
    const totals = await this.summary().catch(() => null);
    if (!totals || !overBudget(s, totals, at)) return;
    this.write({ ...s, budgetDay: localDay(s.tz, at) });
    await this.deliver(budgetPayload(totals, s.budget));
  }

  /** Warns once a day per routine, the first time its own cost today passes the limit. */
  private async checkRoutineBudget(s: DigestSettings): Promise<void> {
    const at = this.now();
    if (s.routineBudget === null || at - this.routineCheckedAt < BUDGET_CHECK_MS) return;
    this.routineCheckedAt = at;
    await refreshStats(1500);
    const over = routinesOverBudget(s, this.routines(), at);
    if (!over.length) return;
    const day = localDay(s.tz, at);
    this.write({ ...s, routineWarned: { ...s.routineWarned, ...Object.fromEntries(over.map((r) => [r.routine, day])) } });
    for (const r of over) await this.deliver(routineBudgetPayload(r, s.routineBudget));
  }

  start(everyMs = 60_000): void {
    setInterval(() => void this.tick().catch((err: Error) => console.warn(`daily summary failed: ${err.message}`)), everyMs).unref();
  }
}
