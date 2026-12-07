// The routines `em routine list --json` finds (project and user folders), so one that has never run can still be
// listed and started from the phone. Asked of `em` itself, so the files are read by the one parser that runs them.

import { execFile } from "node:child_process";

export interface KnownRoutine {
  name: string;
  /** The file `em` read it from; the phone names it to edit it, and the server only edits files `em` listed. */
  file: string;
  description: string;
  days: string[];
  windows: string[];
  repeat: string | null;
  steps: number;
  /** On hold (no new scheduled runs): until a time, or null for no end. Absent when not paused. */
  paused: { until: string | null } | null;
  /** When the next scheduled run should start (RFC 3339); null while one runs, when held with no end, or when the schedule never opens. */
  next: string | null;
  /** What a scheduled run is waiting for ("waiting for wifi Office"), when the routine requires a network or a device; else null. */
  waiting: string | null;
  /** Where a task loop stands; null for a routine without one. */
  loop: { tasks: number | null; from: string | null; max: number | null; until: string | null; pass: number; over: string | null } | null;
  /** What each step does, in order. */
  plan: PlanStep[];
  /** The folder the routine names for its commands, if any. */
  cwd: string | null;
  /** The project folder whose `.em/routines` holds the file; null for a personal routine. */
  project: string | null;
  options: RoutineOption[];
}

/** A choice the routine file declares (which model a run uses): the person picks among `choices`, `value` is what the next step will read. */
export interface RoutineOption {
  key: string;
  label: string;
  choices: string[];
  default: string;
  value: string;
}

export interface PlanStep {
  id: string;
  kind: string;
  what: string;
  timeout: string | null;
  retries?: number;
  on_error?: string;
  steps?: PlanStep[];
}

export interface BadRoutineFile {
  file: string;
  error: string;
}

export interface KnownRoutines {
  routines: KnownRoutine[];
  errors: BadRoutineFile[];
  /** Project folders `em` reads routines from besides the one it runs in. */
  projects: string[];
}

const OK_TTL_MS = 30_000, FAIL_TTL_MS = 60_000, MAX = 50, CAP = 300;
const cache = new Map<string, { at: number; ttl: number; value: KnownRoutines }>();
const NONE: KnownRoutines = { routines: [], errors: [], projects: [] };

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 20).map((s) => s.slice(0, 40)) : []);

const str = (v: unknown, n: number): string => (typeof v === "string" ? v.slice(0, n) : "");

function parsePlan(p: unknown, limit = 40): PlanStep[] {
  if (!Array.isArray(p)) return [];
  return p.slice(0, limit).flatMap((s: Record<string, unknown>): PlanStep[] =>
    typeof s?.id === "string" && typeof s.kind === "string"
      ? [{
        id: s.id.slice(0, 64),
        kind: s.kind.slice(0, 8),
        what: str(s.what, 170),
        timeout: typeof s.timeout === "string" ? s.timeout.slice(0, 12) : null,
        ...(typeof s.retries === "number" ? { retries: s.retries } : {}),
        ...(s.on_error === "continue" ? { on_error: "continue" } : {}),
        ...(Array.isArray(s.steps) ? { steps: parsePlan(s.steps, 20) } : {}),
      }]
      : []);
}

function parseOptions(o: unknown): RoutineOption[] {
  if (!o || typeof o !== "object" || Array.isArray(o)) return [];
  return Object.entries(o as Record<string, Record<string, unknown>>).slice(0, 8).flatMap(([key, v]): RoutineOption[] => {
    const choices = Array.isArray(v?.choices) ? v.choices.filter((c): c is string => typeof c === "string" && c !== "").slice(0, 20).map((c) => c.slice(0, 80)) : [];
    if (!choices.length || typeof v.default !== "string") return [];
    const value = typeof v.value === "string" && choices.includes(v.value) ? v.value : v.default.slice(0, 80);
    return [{ key: key.slice(0, 64), label: typeof v.label === "string" && v.label ? v.label.slice(0, 40) : key.slice(0, 64), choices, default: v.default.slice(0, 80), value }];
  });
}

function parseLoop(l: unknown): KnownRoutine["loop"] {
  const o = l as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  return {
    tasks: typeof o.tasks === "number" ? o.tasks : null,
    from: typeof o.from === "string" ? o.from.slice(0, 160) : null,
    max: typeof o.max === "number" ? o.max : null,
    until: typeof o.until === "string" ? o.until.slice(0, 40) : null,
    pass: typeof o.pass === "number" ? o.pass : 0,
    over: typeof o.over === "string" ? o.over.slice(0, 80) : null,
  };
}

export function parseKnown(raw: string): KnownRoutines | null {
  try {
    const o = JSON.parse(raw) as { routines?: unknown; errors?: unknown; projects?: unknown };
    if (!Array.isArray(o.routines)) return null;
    const routines = o.routines.slice(0, MAX).flatMap((r: Record<string, unknown>): KnownRoutine[] =>
      typeof r?.name === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(r.name)
        ? [{
          name: r.name,
          file: typeof r.file === "string" ? r.file.slice(0, CAP) : "",
          description: typeof r.description === "string" ? r.description.slice(0, CAP) : "",
          days: strings(r.days),
          windows: strings(r.windows),
          repeat: typeof r.repeat === "string" ? r.repeat.slice(0, 20) : null,
          steps: typeof r.steps === "number" ? r.steps : 0,
          loop: parseLoop(r.loop),
          plan: parsePlan(r.plan),
          cwd: typeof r.cwd === "string" && r.cwd ? r.cwd.slice(0, CAP) : null,
          project: typeof r.project === "string" && r.project ? r.project.slice(0, CAP) : null,
          options: parseOptions(r.options),
          next: typeof r.next === "string" ? r.next.slice(0, 40) : null,
          waiting: typeof r.waiting === "string" && r.waiting ? r.waiting.slice(0, 200) : null,
          paused: r.paused && typeof r.paused === "object" ? { until: typeof (r.paused as Record<string, unknown>).until === "string" ? ((r.paused as Record<string, unknown>).until as string).slice(0, 40) : null } : null,
        }]
        : []);
    const errors = (Array.isArray(o.errors) ? o.errors : []).slice(0, 10).flatMap((e: Record<string, unknown>): BadRoutineFile[] =>
      typeof e?.file === "string" && typeof e?.error === "string" ? [{ file: e.file.slice(0, CAP), error: e.error.slice(0, CAP) }] : []);
    const projects = (Array.isArray(o.projects) ? o.projects : []).slice(0, 30).filter((p): p is string => typeof p === "string").map((p) => p.slice(0, CAP));
    return { routines, errors, projects };
  } catch {
    return null;
  }
}

/** True for the stand-in answer given when `em` could not list its routines: an empty list that means "unknown", not "none". */
export const listUnavailable = (k: KnownRoutines): boolean => k === NONE;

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
