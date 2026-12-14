// The latest run of each `em routine`, read from its state files, and the two actions a phone may start:
// run now and retry. The engine owns the state; this only reads it and spawns `em routine <action> <name>`.

import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { detachedCommand } from "./detach.ts";
import { lockHeld, stopRequestPath, withLive } from "./routine-live.ts";
import { routinesStateDir } from "./gates.ts";

export type RunStatus = "running" | "waiting" | "done" | "failed" | "abandoned";

export interface RoutineStep {
  id: string;
  status: string;
  /** How many items a scan or pick produced. */
  items?: number;
  error?: string;
  /** For a step waiting to be tried again (a retry delay, or a rate limit): when. */
  retryAt?: string;
  /** For a step waiting for the person: when it began waiting (the run itself may have started hours before). */
  since?: string;
}

export interface RoutineRun {
  routine: string;
  key: string;
  status: RunStatus;
  manual: boolean;
  /** Whether the run put a question to the person (a step with a gate): someone is waiting to hear how it ended. */
  asked: boolean;
  started: string;
  finished: string | null;
  error: string | null;
  steps: RoutineStep[];
  /** The command or request running right now (the engine writes it before the step starts and clears it after). */
  current?: { step: string; since: string };
  /** The last two lines of what the last step that printed text produced, on a finished run: the result it is judged by (a commit hash, CI). */
  result?: string;
  /** For a run marked running: whether a tick holds the routine's lock, so something is really working on it. */
  live?: boolean;
  /** The task of a looping routine this run works on. */
  task?: { index: number; total: number; pass: number; label: string };
}

export const NAME_RE = /^[A-Za-z0-9._-]{1,80}$/;
const STATUSES = new Set<string>(["running", "waiting", "done", "failed", "abandoned"]);
const MAX_ROUTINES = 30, MAX_STEPS = 120, CAP = 400;

const runsDir = () => join(routinesStateDir(), "runs");
/** How long a step ran, when it has both times. */
const tookMs = (s: Record<string, unknown>): number | undefined => {
  const ms = Date.parse(String(s.ended)) - Date.parse(String(s.started));
  return ms >= 0 ? ms : undefined;
};

const cap = (s: unknown) => (typeof s === "string" ? s.slice(0, CAP) : undefined);

const LABEL_KEYS = ["title", "name", "description", "summary", "task_id", "id", "key"];

/** A one-line name for a task: the text itself, else the first of a few common fields, else its first text field. */
export function taskLabel(v: unknown): string {
  if (typeof v === "string" || typeof v === "number") return String(v).slice(0, 80);
  if (v === null || typeof v !== "object") return "";
  const o = v as Record<string, unknown>;
  const key = LABEL_KEYS.find((k) => typeof o[k] === "string" && o[k] !== "") ?? Object.keys(o).find((k) => typeof o[k] === "string" && o[k] !== "");
  return key ? String(o[key]).slice(0, 80) : "";
}

function parseTask(t: unknown): RoutineRun["task"] {
  const o = t as Record<string, unknown> | null;
  if (!o || typeof o !== "object" || typeof o.index !== "number" || typeof o.total !== "number") return undefined;
  return { index: o.index, total: o.total, pass: typeof o.pass === "number" ? o.pass : 1, label: taskLabel(o.value) };
}

function parseCurrent(c: unknown): RoutineRun["current"] {
  const o = c as Record<string, unknown> | null;
  return o && typeof o === "object" && typeof o.step === "string" && typeof o.since === "string" ? { step: o.step.slice(0, 80), since: o.since.slice(0, 40) } : undefined;
}

function resultOf(steps: Record<string, Record<string, unknown>>): string | undefined {
  const printed = Object.entries(steps).filter(([, s]) => s?.status === "done" && typeof s.out === "string" && s.out.trim() !== "");
  printed.sort(([a, x], [b, y]) => String(x.started ?? "~").localeCompare(String(y.started ?? "~")) || a.localeCompare(b));
  const last = printed.at(-1)?.[1].out as string | undefined;
  const text = last?.split("\n").map((l) => l.trim()).filter(Boolean).slice(-2).join(" · ").slice(0, 200);
  return text || undefined;
}

export function parseRun(raw: string): RoutineRun | null {
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (typeof o.routine !== "string" || typeof o.key !== "string" || typeof o.status !== "string" || !STATUSES.has(o.status)) return null;
    const steps = Object.entries((o.steps ?? {}) as Record<string, Record<string, unknown>>)
      .filter(([, s]) => typeof s?.status === "string")
      .sort(([a, x], [b, y]) => String(x.started ?? "~").localeCompare(String(y.started ?? "~")) || a.localeCompare(b))
      .slice(0, MAX_STEPS)
      .map(([id, s]) => ({ id: id.slice(0, 80), status: s.status as string, ...(Array.isArray(s.items) ? { items: s.items.length } : {}), ...(cap(s.error) ? { error: cap(s.error) } : {}), ...(s.status === "retry" && typeof s.not_before === "string" ? { retryAt: s.not_before.slice(0, 40) } : {}), ...(s.status === "waiting" && typeof s.started === "string" ? { since: s.started.slice(0, 40) } : {}), ...(Number.isFinite(Date.parse(String(s.started))) ? { began: Date.parse(String(s.started)) } : {}), ...(tookMs(s) !== undefined ? { took: tookMs(s) } : {}) }));
    const result = o.status === "done" ? resultOf((o.steps ?? {}) as Record<string, Record<string, unknown>>) : undefined;
    return {
      routine: o.routine.slice(0, 80),
      key: o.key.slice(0, 80),
      status: o.status as RunStatus,
      manual: o.manual === true,
      asked: Object.values((o.steps ?? {}) as Record<string, Record<string, unknown>>).some((s) => typeof s?.gate === "string"),
      started: String(o.started ?? ""),
      finished: typeof o.finished === "string" ? o.finished : null,
      error: cap(o.error) ?? null,
      steps,
      ...(result ? { result } : {}),
      ...(parseTask(o.task) ? { task: parseTask(o.task) } : {}),
      ...(parseCurrent(o.current) ? { current: parseCurrent(o.current) } : {}),
    };
  } catch {
    return null;
  }
}

function newestRun(dir: string): RoutineRun | null {
  let files: { f: string; t: number }[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs }));
  } catch {
    return null;
  }
  files.sort((a, b) => b.t - a.t);
  for (const { f } of files.slice(0, 3)) {
    try {
      const run = parseRun(readFileSync(join(dir, f), "utf8"));
      if (run) return run;
    } catch {
      // a file removed by the engine's prune between listing and reading
    }
  }
  return null;
}

/** One entry per routine that has run, the most recently active first. */
export function listRoutineRuns(): RoutineRun[] {
  let names: string[];
  try {
    names = readdirSync(runsDir());
  } catch {
    return [];
  }
  const runs = names.slice(0, 200).map((n) => newestRun(join(runsDir(), n))).filter((r): r is RoutineRun => r !== null).map(withLive);
  return runs.sort((a, b) => b.started.localeCompare(a.started)).slice(0, MAX_ROUTINES);
}

/** The last few runs of one routine, newest first: what a card's History lists. */
export function routineHistory(name: string, limit = 10): RoutineRun[] {
  if (!NAME_RE.test(name)) return [];
  const dir = join(runsDir(), name);
  const runs: RoutineRun[] = [];
  try {
    const files = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ f, t: statSync(join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t);
    for (const { f } of files) {
      if (runs.length >= limit) break;
      try {
        const run = parseRun(readFileSync(join(dir, f), "utf8"));
        if (run) runs.push(withLive(run));
      } catch {
        // a file the engine pruned between listing and reading
      }
    }
  } catch {
    // no such routine
  }
  return runs;
}

export type Action = "run" | "retry" | "stop" | "pause" | "resume";
/** How long a phone may pause for; none means until resumed. */
export const HOLDS = new Set(["12h", "1d", "7d"]);
export type ActionResult = { ok: true; note?: string } | { ok: false; status: number; error: string };

/**
 * Starts `em routine run|retry|pause|resume <name>` detached. A run in progress, a retry of a run that did not fail, or a stop
 * with nothing running is refused. A stop runs to completion instead and carries em's one-line answer: em either closes the run
 * at once or only asks the tick working on it to kill its step, and without em saying which, a stop that has not landed yet
 * looks exactly like a stop that never arrived.
 */
export async function startRoutine(action: Action, name: string, hold?: string): Promise<ActionResult> {
  if (!NAME_RE.test(name)) return { ok: false, status: 400, error: "bad routine name" };
  if (hold !== undefined && (action !== "pause" || !HOLDS.has(hold))) return { ok: false, status: 400, error: "bad pause length" };
  const latest = listRoutineRuns().find((r) => r.routine === name);
  if (action === "retry" && latest?.status !== "failed") return { ok: false, status: 409, error: "the latest run did not fail" };
  if (action === "run" && (latest?.status === "running" || latest?.status === "waiting")) {
    return { ok: false, status: 409, error: "a run is already in progress" };
  }
  if (action === "stop" && latest?.status !== "running" && latest?.status !== "waiting") return { ok: false, status: 409, error: "nothing is running" };
  if (action === "stop") return stopRoutine(name);
  const bin = process.env.EM_ROUTINE_BIN || "em";
  // Detached spawns fail silently, so a rebuild in progress would swallow the tap: say the action never started instead.
  if (!(bin.includes("/") ? existsSync(bin) : Bun.which(bin) !== null)) {
    return { ok: false, status: 500, error: `em's binary cannot run right now (${bin}); the ${action} never started` };
  }
  try {
    const [cmd, args] = detachedCommand(bin, ["routine", action, name, ...(hold ? ["--for", hold] : [])]);
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
    return { ok: true };
  } catch (err) {
    return { ok: false, status: 500, error: (err as Error).message };
  }
}
const STOP_WAIT_MS = 10_000;

/** Runs `em routine stop <name>` to completion and returns em's answer line; an em that refuses or never answers becomes an error, not a silent ok. An em whose binary cannot run at all is answered without a spawn (emWithoutBinary). */
function stopRoutine(name: string): Promise<ActionResult> {
  const bin = process.env.EM_ROUTINE_BIN || "em";
  const runnable = bin.includes("/") ? existsSync(bin) : Bun.which(bin) !== null;
  if (!runnable) return Promise.resolve(emWithoutBinary(name, `no executable at ${bin}`));
  const [cmd, args] = detachedCommand(bin, ["routine", "stop", name]);
  const { promise, resolve } = Promise.withResolvers<ActionResult>();
  let child: ChildProcess;
  try {
    child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    resolve(emWithoutBinary(name, (err as Error).message));
    return promise;
  }
  let out = "";
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, STOP_WAIT_MS);
  child.stdout?.on("data", (d) => {
    out += d.toString();
  });
  child.stderr?.on("data", (d) => {
    out += d.toString();
  });
  child.on("error", (err) => {
    clearTimeout(timer);
    resolve(emWithoutBinary(name, err.message));
  });
  child.on("close", (code) => {
    clearTimeout(timer);
    const line = out.split("\n").map((l) => l.trim()).find((l) => l) ?? "";
    if (timedOut) resolve({ ok: false, status: 504, error: `em routine stop did not answer in ${STOP_WAIT_MS / 1000} s` });
    else if (code === 0) resolve({ ok: true, note: line || "em gave no answer" });
    // em always says why it refused; silence means it never ran (a rebuild replaced the binary under the spawn).
    else if (!line) resolve(emWithoutBinary(name, `em routine stop exited ${code} without answering`));
    else resolve({ ok: false, status: 500, error: line });
  });
  return promise;
}

/**
 * em itself could not run — a cargo rebuild leaves its binary gone for minutes, and every stop tap then failed with a spawn
 * error while the run carried on. The tick working on the run is still alive (a deleted file does not kill a process) and polls
 * the engine's stop-request file, the same one `em routine stop` writes, so ask it directly. With no tick there is nothing to
 * ask: say that stop waits for em instead of showing a spawn error.
 */
function emWithoutBinary(name: string, why: string): ActionResult {
  if (!lockHeld(name)) return { ok: false, status: 500, error: `em could not run (${why}); nothing is advancing this run, so stop waits for em's binary to be back` };
  const stopFile = stopRequestPath(name);
  try {
    mkdirSync(dirname(stopFile), { recursive: true }); // the engine's write_private creates it too; a state dir with no stop yet has none
    writeFileSync(stopFile, "1", { mode: 0o600 });
  } catch (err) {
    return { ok: false, status: 500, error: (err as Error).message };
  }
  return { ok: true, note: `${name}: asked the running tick to stop (em's binary could not run)` };
}
