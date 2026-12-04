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
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const defaultDigest = (): DigestSettings => ({ enabled: false, time: "18:00", tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lastSent: null });

/** The part of the settings a request may set, or null when it is not valid. */
export function parseDigestInput(body: unknown): Pick<DigestSettings, "enabled" | "time" | "tz"> | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.enabled !== "boolean" || typeof b.time !== "string" || typeof b.tz !== "string") return null;
  if (!HHMM.test(b.time) || b.tz.length > 64 || !validZone(b.tz)) return null;
  return { enabled: b.enabled, time: b.time, tz: b.tz };
}

/** The calendar day at `now` in `tz`, as YYYY-MM-DD. */
export const localDay = (tz: string, now: number): string => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);

/** Whether the time has come and today's summary has not gone out. */
export function digestDue(s: DigestSettings, now: number): boolean {
  return s.enabled && s.lastSent !== localDay(s.tz, now) && localMinutes(s.tz, now) >= minutes(s.time);
}

const tokens = (n: number): string => {
  for (const [size, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) if (n >= size) return `${(n / size).toFixed(n / size >= 100 ? 0 : 1).replace(/\.0$/, "")}${unit}`;
  return String(n);
};

const line = (t: AgentTotal): string => [t.source, t.cost === null ? null : `$${t.cost.toFixed(2)}`, `${tokens(t.tokens)} tokens`, `${t.requests} request${t.requests === 1 ? "" : "s"}`].filter(Boolean).join(" · ");

/** Whether any agent did anything today. */
export const hasActivity = (totals: AgentTotal[]): boolean => totals.some((t) => t.available && t.requests > 0);

/** The notification for today's totals. The headline cost leaves out an agent that records no price; the lines say which. */
export function digestPayload(totals: AgentTotal[]): PushPayload {
  const active = totals.filter((t) => t.available && t.requests > 0);
  const cost = active.reduce((n, t) => n + (t.cost ?? 0), 0);
  const all = active.reduce((n, t) => n + t.tokens, 0);
  return {
    title: active.length ? `Today: $${cost.toFixed(2)} · ${tokens(all)} tokens` : "Today: no agent activity",
    body: active.map(line).join("\n"),
    paneId: null,
    tag: "digest",
    kind: "digest",
  };
}
