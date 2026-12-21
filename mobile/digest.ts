// The daily summary: once a day, at a time the user chooses, one notification with what the agents cost and used today.

import { localMinutes, minutes, validZone } from "./push-prefs.ts";
import type { PushPayload } from "./push.ts";
import type { AgentTotal } from "./stats-summary.ts";

export interface DigestSettings {
  enabled: boolean;
  /** HH:MM in `tz`. */
  time: string;
  tz: string;
  /** The local day (YYYY-MM-DD in `tz`) the last summary went out, so a day gets one. */
  lastSent: string | null;
  /** Warn once a day when the day's cost passes this many dollars; null: no warning. */
  budget: number | null;
  /** The local day the warning last went out. */
  budgetDay: string | null;
  /** Warn once a day for each routine whose own cost today passes this many dollars; null: no warning. */
  routineBudget: number | null;
  /** Routine -> the local day its warning last went out. */
  routineWarned: Record<string, string>;
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const defaultDigest = (): DigestSettings => ({ enabled: false, time: "18:00", tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lastSent: null, budget: null, budgetDay: null, routineBudget: null, routineWarned: {} });

/** The part of the settings a request may set, or null when it is not valid. */
const validLimit = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= 100_000;

export function parseDigestInput(body: unknown): (Pick<DigestSettings, "enabled" | "time" | "tz" | "budget"> & { routineBudget?: number | null }) | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.enabled !== "boolean" || typeof b.time !== "string" || typeof b.tz !== "string") return null;
  if (!HHMM.test(b.time) || b.tz.length > 64 || !validZone(b.tz)) return null;
  const budget = b.budget ?? null;
  if (budget !== null && !validLimit(budget)) return null;
  const parsed = { enabled: b.enabled, time: b.time, tz: b.tz, budget: budget === null ? null : Math.round(budget * 100) / 100 };
  if (b.routineBudget === undefined) return parsed; // an older client leaves the routine limit as it was
  if (b.routineBudget !== null && !validLimit(b.routineBudget)) return null;
  return { ...parsed, routineBudget: b.routineBudget === null ? null : Math.round(b.routineBudget * 100) / 100 };
}

/** The calendar day at `now` in `tz`, as YYYY-MM-DD. */
export const localDay = (tz: string, now: number): string => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Whether the time has come and today's summary has not gone out. */
export function digestDue(s: DigestSettings, now: number): boolean {
  return s.enabled && s.lastSent !== localDay(s.tz, now) && localMinutes(s.tz, now) >= minutes(s.time);
}

const money = (n: number): string => `$${n.toFixed(2)}`;

const tokens = (n: number): string => {
  for (const [size, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) if (n >= size) return `${(n / size).toFixed(n / size >= 100 ? 0 : 1).replace(/\.0$/, "")}${unit}`;
  return String(n);
};

const line = (t: AgentTotal): string => [t.source, t.cost === null ? null : money(t.cost), `${tokens(t.tokens)} tokens`, `${t.requests} request${t.requests === 1 ? "" : "s"}`].filter(Boolean).join(" · ");

/** Whether any agent did anything today. */
export const hasActivity = (totals: AgentTotal[]): boolean => totals.some((t) => t.available && t.requests > 0);

/** What autopilot did today: answered, and left for you. */
export interface AutopilotDay {
  answered: number;
  left: number;
  /** Of those left, how many stopped waiting later (you answered them), so the rest are still open. */
  resolved?: number;
}

/** One routine's cost today, for the summary's routine line. */
export interface RoutineDay {
  routine: string;
  cost: number;
}

const MAX_ROUTINES = 3;

/** "routines · $68 (koufu-daily-tasks $39, em-pi-features $20)"; a routine that records no price is left out, and so is the line when none cost anything. */
export function routinesLine(rows: RoutineDay[]): string | null {
  const priced = rows.filter((r) => r.cost > 0).sort((a, b) => b.cost - a.cost);
  if (!priced.length) return null;
  const total = priced.reduce((n, r) => n + r.cost, 0);
  const shown = priced.slice(0, MAX_ROUTINES).map((r) => `${r.routine} ${money(r.cost)}`);
  return `routines \u00b7 ${money(total)} (${shown.join(", ")}${priced.length > MAX_ROUTINES ? `, ${priced.length - MAX_ROUTINES} more` : ""})`;
}

const autopilotLine = (a: AutopilotDay): string => {
  const open = Math.max(0, a.left - (a.resolved ?? 0));
  return `autopilot · answered ${a.answered}${a.left ? `, left ${a.left} for you${a.resolved !== undefined ? ` (${open} still open)` : ""}` : ""}`;
};

/** The notification for today's totals. The headline cost leaves out an agent that records no price; the lines say which. */
export function digestPayload(totals: AgentTotal[], autopilot: AutopilotDay | null = null, routines: RoutineDay[] = []): PushPayload {
  const active = totals.filter((t) => t.available && t.requests > 0);
  const cost = active.reduce((n, t) => n + (t.cost ?? 0), 0);
  const all = active.reduce((n, t) => n + t.tokens, 0);
  const routineLine = routinesLine(routines);
  return {
    title: active.length ? `Today: ${money(cost)} · ${tokens(all)} tokens` : "Today: no agent activity",
    body: [...active.map(line), ...(routineLine ? [routineLine] : []), ...(autopilot && autopilot.answered + autopilot.left > 0 ? [autopilotLine(autopilot)] : [])].join("\n"),
    paneId: null,
    view: "stats",
    tag: "digest",
    kind: "digest",
  };
}

/** What today's agents have cost so far; an agent that records no price adds nothing. */
export const costToday = (totals: AgentTotal[]): number => totals.filter((t) => t.available).reduce((n, t) => n + (t.cost ?? 0), 0);

/** Whether the day's cost has passed the budget and the warning has not gone out today. */
export const overBudget = (s: DigestSettings, totals: AgentTotal[], now: number): boolean => s.budget !== null && s.budgetDay !== localDay(s.tz, now) && costToday(totals) >= s.budget;

export function budgetPayload(totals: AgentTotal[], budget: number): PushPayload {
  return { title: `Over today's budget: ${money(costToday(totals))} of ${money(budget)}`, body: totals.filter((t) => t.available && t.requests > 0).map(line).join("\n"), paneId: null, view: "stats", tag: "budget", kind: "budget" };
}

/** The routines whose cost today passed the per-routine limit and have not been warned about today, dearest first. */
export function routinesOverBudget(s: DigestSettings, rows: RoutineDay[], now: number): RoutineDay[] {
  if (s.routineBudget === null) return [];
  const day = localDay(s.tz, now);
  return rows.filter((r) => r.cost >= s.routineBudget! && s.routineWarned[r.routine] !== day).sort((a, b) => b.cost - a.cost);
}

export function routineBudgetPayload(r: RoutineDay, budget: number): PushPayload {
  return { title: `${r.routine} has spent ${money(r.cost)} today`, body: `Over the ${money(budget)} a day you set for one routine. Pause it from the Inbox if that is too much.`, paneId: null, view: "inbox", tag: `budget-${r.routine}`, kind: "budget" };
}
