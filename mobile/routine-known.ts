// The routines `em routine list --json` finds (project and user folders), so one that has never run can still be
// listed and started from the phone. Asked of `em` itself, so the files are read by the one parser that runs them.

import { execFile } from "node:child_process";

export interface KnownRoutine {
  name: string;
  description: string;
  days: string[];
  windows: string[];
  repeat: string | null;
  steps: number;
  /** On hold (no new scheduled runs): until a time, or null for no end. Absent when not paused. */
  paused: { until: string | null } | null;
  /** When the next scheduled run should start (RFC 3339); null while one runs, when held with no end, or when the schedule never opens. */
  next: string | null;
  /** Where a task loop stands; null for a routine without one. */
  loop: { max: number | null; until: string | null; pass: number; over: string | null } | null;
}

export interface BadRoutineFile {
  file: string;
  error: string;
}

export interface KnownRoutines {
  routines: KnownRoutine[];
  errors: BadRoutineFile[];
}

const OK_TTL_MS = 30_000, FAIL_TTL_MS = 60_000, MAX = 50, CAP = 300;
const cache = new Map<string, { at: number; ttl: number; value: KnownRoutines }>();
const NONE: KnownRoutines = { routines: [], errors: [] };

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 20).map((s) => s.slice(0, 40)) : []);

function parseLoop(l: unknown): KnownRoutine["loop"] {
  const o = l as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  return {
    max: typeof o.max === "number" ? o.max : null,
    until: typeof o.until === "string" ? o.until.slice(0, 40) : null,
    pass: typeof o.pass === "number" ? o.pass : 0,
    over: typeof o.over === "string" ? o.over.slice(0, 80) : null,
  };
}

export function parseKnown(raw: string): KnownRoutines | null {
  try {
    const o = JSON.parse(raw) as { routines?: unknown; errors?: unknown };
    if (!Array.isArray(o.routines)) return null;
    const routines = o.routines.slice(0, MAX).flatMap((r: Record<string, unknown>): KnownRoutine[] =>
      typeof r?.name === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(r.name)
        ? [{
          name: r.name,
          description: typeof r.description === "string" ? r.description.slice(0, CAP) : "",
          days: strings(r.days),
          windows: strings(r.windows),
          repeat: typeof r.repeat === "string" ? r.repeat.slice(0, 20) : null,
          steps: typeof r.steps === "number" ? r.steps : 0,
          loop: parseLoop(r.loop),
          next: typeof r.next === "string" ? r.next.slice(0, 40) : null,
          paused: r.paused && typeof r.paused === "object" ? { until: typeof (r.paused as Record<string, unknown>).until === "string" ? ((r.paused as Record<string, unknown>).until as string).slice(0, 40) : null } : null,
        }]
        : []);
    const errors = (Array.isArray(o.errors) ? o.errors : []).slice(0, 10).flatMap((e: Record<string, unknown>): BadRoutineFile[] =>
      typeof e?.file === "string" && typeof e?.error === "string" ? [{ file: e.file.slice(0, CAP), error: e.error.slice(0, CAP) }] : []);
    return { routines, errors };
  } catch {
    return null;
  }
}

/** Forget the cached list, so the next ask sees a change just made. */
export const forgetKnownRoutines = (): void => cache.clear();

/** Cached: the list is asked for by a screen that polls, and the files rarely change. A missing or failing `em` is an empty list. */
export async function knownRoutines(now = Date.now()): Promise<KnownRoutines> {
  const bin = process.env.EM_ROUTINE_BIN || "em";
  const hit = cache.get(bin);
  if (hit && now - hit.at < hit.ttl) return hit.value;
  const raw = await new Promise<string>((resolve) => {
    execFile(bin, ["routine", "list", "--json"], { timeout: 5_000, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? "" : String(out)));
  });
  const value = parseKnown(raw);
  cache.set(bin, { at: now, ttl: value ? OK_TTL_MS : FAIL_TTL_MS, value: value ?? NONE });
  return value ?? NONE;
}
