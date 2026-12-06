// What one device wants to be pushed: which kinds of notification, and quiet hours. Kept with the device's push
// subscription, so each phone chooses for itself.

export type PushKind = "finish" | "needs" | "idle" | "digest" | "budget" | "quota" | "stalled" | "gate";

export interface Prefs {
  finish: boolean;
  needs: boolean;
  idle: boolean;
  /** The daily summary; absent (a device that never chose) means on. */
  digest?: boolean;
  /** The daily budget warning; absent means on. */
  budget?: boolean;
  /** The quota-running-low warning; absent means on. */
  quota?: boolean;
  /** A run that is going but has written nothing for a quarter of an hour; absent means OFF (the only one that is). */
  stalled?: boolean;
  /** A routine gate waiting for a decision; absent means on. */
  gate?: boolean;
  /** Pushes are held back between `from` and `to` (HH:MM, may cross midnight) in the device's own time zone. */
  quiet: { from: string; to: string; tz: string } | null;
}

export const DEFAULT_PREFS: Prefs = { finish: true, needs: true, idle: true, quiet: null };

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
export const minutes = (t: string): number => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

export const validZone = (tz: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Prefs from a request body, or null when it is not a full, valid set. */
export function parsePrefs(body: unknown): Prefs | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.finish !== "boolean" || typeof b.needs !== "boolean" || typeof b.idle !== "boolean") return null;
  if ((b.digest !== undefined && typeof b.digest !== "boolean") || (b.budget !== undefined && typeof b.budget !== "boolean") || (b.quota !== undefined && typeof b.quota !== "boolean") || (b.stalled !== undefined && typeof b.stalled !== "boolean") || (b.gate !== undefined && typeof b.gate !== "boolean")) return null;
  const digest = { ...(b.digest !== undefined && { digest: b.digest }), ...(b.budget !== undefined && { budget: b.budget }), ...(b.quota !== undefined && { quota: b.quota }), ...(b.stalled !== undefined && { stalled: b.stalled }), ...(b.gate !== undefined && { gate: b.gate }) };
  if (b.quiet === null || b.quiet === undefined) return { finish: b.finish, needs: b.needs, idle: b.idle, ...digest, quiet: null };
  const q = b.quiet as Record<string, unknown>;
  if (typeof q.from !== "string" || typeof q.to !== "string" || typeof q.tz !== "string") return null;
  if (!HHMM.test(q.from) || !HHMM.test(q.to) || q.tz.length > 64 || !validZone(q.tz)) return null;
  return { finish: b.finish, needs: b.needs, idle: b.idle, ...digest, quiet: { from: q.from, to: q.to, tz: q.tz } };
}

/** Minutes past midnight in `tz` at `now`. */
export function localMinutes(tz: string, now: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

export function inQuietHours(quiet: Prefs["quiet"], now: number): boolean {
  if (!quiet) return false;
  const [from, to, at] = [minutes(quiet.from), minutes(quiet.to), localMinutes(quiet.tz, now)];
  if (from === to) return false;
  return from < to ? at >= from && at < to : at >= from || at < to;
}

/** Whether this device wants a push of `kind` now. A push with no kind (the test button) always goes through. */
export function wants(prefs: Prefs | undefined, kind: PushKind | undefined, now: number): boolean {
  if (!kind) return true;
  const p = prefs ?? DEFAULT_PREFS;
  const on = kind === "stalled" ? p.stalled === true : p[kind] !== false;
  return on && !inQuietHours(p.quiet, now);
}
