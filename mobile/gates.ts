// Gate files written by `em routine`: open decision points that need a human answer.
// The gate file is the whole interface: the engine writes them open, the phone answers them atomically.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { detachedCommand } from "./detach.ts";

export interface GateOption {
  id: string;
  label: string;
  detail?: string;
}

export interface GateAnswer {
  selected: string[];
  /** What was typed, for a text question. */
  text?: string;
  by: string;
  at: string;
}

export interface GateFile {
  v: 1;
  id: string;
  routine: string;
  run: string;
  step: string;
  title: string;
  body: string;
  options: GateOption[];
  multi: boolean;
  min: number;
  /** `text` for a question answered by typing. For one, `min` and `max` are characters and `options` is empty. */
  input?: "text";
  max?: number;
  placeholder?: string;
  created: string;
  expires: string | null;
  status: "open" | "answered" | "expired" | "cancelled";
  answer: GateAnswer | null;
  [key: string]: unknown;
}

/** The client-safe, capped shape sent over the API. */
export interface ClientGate {
  id: string;
  routine: string;
  run: string;
  step: string;
  title: string;
  body: string;
  options: { id: string; label: string; detail?: string }[];
  multi: boolean;
  min: number;
  input?: "text";
  max?: number;
  placeholder?: string;
  created: string;
  expires: string | null;
  status: "open" | "answered" | "expired" | "cancelled";
  answer: GateAnswer | null;
}

const ID_RE = /^[A-Za-z0-9._@:-]{1,120}$/;
const CAP_TITLE = 200, CAP_BODY = 2000, CAP_LABEL = 200, CAP_DETAIL = 400, CAP_OPTIONS = 100;

export function routinesStateDir(): string {
  return process.env.EM_ROUTINES_STATE ?? join(process.env.XDG_STATE_HOME ?? join(homedir(), ".local", "state"), "em", "routines");
}

export function gatesDir(): string {
  return join(routinesStateDir(), "gates");
}

function isOption(v: unknown): v is { id: string; label: string; detail?: string } {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.label === "string" &&
    (o.detail === undefined || typeof o.detail === "string")
  );
}

export function parseGateFile(raw: string, fileName: string): GateFile | null {
  try {
    const o: unknown = JSON.parse(raw);
    if (typeof o !== "object" || o === null) return null;
    const g = o as Record<string, unknown>;
    if (g.v !== 1) return null;
    if (typeof g.id !== "string" || !ID_RE.test(g.id)) return null;
    if (g.id !== fileName) return null;
    if (typeof g.routine !== "string" || typeof g.run !== "string" || typeof g.step !== "string") return null;
    if (typeof g.title !== "string" || typeof g.body !== "string") return null;
    if (!Array.isArray(g.options) || g.options.length > CAP_OPTIONS) return null;
    if (!g.options.every(isOption)) return null;
    if (typeof g.multi !== "boolean" || typeof g.min !== "number") return null;
    if (typeof g.created !== "string") return null;
    if (g.expires !== null && typeof g.expires !== "string") return null;
    if (!["open", "answered", "expired", "cancelled"].includes(g.status as string)) return null;
    return g as unknown as GateFile;
  } catch {
    return null;
  }
}

export function capGate(g: GateFile): ClientGate {
  return {
    id: g.id,
    routine: g.routine,
    run: g.run,
    step: g.step,
    title: g.title.slice(0, CAP_TITLE),
    body: g.body.slice(0, CAP_BODY),
    options: g.options.slice(0, CAP_OPTIONS).map((o) => ({
      id: o.id,
      label: o.label.slice(0, CAP_LABEL),
      ...(o.detail !== undefined && { detail: o.detail.slice(0, CAP_DETAIL) }),
    })),
    multi: g.multi,
    min: g.min,
    ...(g.input === "text" && { input: "text" as const, max: g.max, ...(typeof g.placeholder === "string" && { placeholder: g.placeholder.slice(0, CAP_LABEL) }) }),
    created: g.created,
    expires: g.expires,
    status: g.status,
    answer: g.answer && { ...g.answer, ...(typeof g.answer.text === "string" && { text: g.answer.text.slice(0, CAP_BODY) }) },
  };
}

/** An open gate past its expiry is dead even before the engine's next tick rewrites it: readers must agree with `answerGate`, which refuses it. */
export function asLive(g: GateFile, now = new Date()): GateFile {
  if (g.status !== "open" || !g.expires) return g;
  const exp = new Date(g.expires);
  return !Number.isNaN(exp.getTime()) && now >= exp ? { ...g, status: "expired" } : g;
}

/** All valid gates from `dir`: open ones newest-created first, then 10 most-recent non-open ones. */
export function listGates(dir = gatesDir()): ClientGate[] {
  if (!existsSync(dir)) return [];
  const now = new Date();
  const gates: ClientGate[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    const id = name.slice(0, -5);
    if (!ID_RE.test(id)) continue;
    let raw: string;
    try {
      raw = readFileSync(join(dir, name), "utf8");
    } catch {
      continue;
    }
    const g = parseGateFile(raw, id);
    if (!g) continue;
    gates.push(capGate(asLive(g, now)));
  }
  const open = gates.filter((g) => g.status === "open").sort((a, b) => b.created.localeCompare(a.created));
  const done = gates
    .filter((g) => g.status !== "open")
    .sort((a, b) => (b.answer?.at ?? b.created).localeCompare(a.answer?.at ?? a.created))
    .slice(0, 10);
  return [...open, ...done];
}

/** Best-effort, after an answer: spawns `em routine tick <routine>` detached so the run waiting on it carries on (the `em` of EM_ROUTINE_BIN, like every other routine call; EM_ROUTINE_TICK replaces the whole command); skips notices of ended runs, ignores errors, never waits. */
export function tickRoutine({ routine, step }: { routine: string; step: string }): void {
  // The engine posts these when a run has already ended; no run waits on the OK, so a tick would only start the next run at once.
  // A routine failing on every run then reposted its notice seconds after each OK (25 in two minutes on 2026-12-14).
  if (step === "failed" || step === "circuit-breaker") return;
  try {
    const cmd = process.env.EM_ROUTINE_TICK ? process.env.EM_ROUTINE_TICK.split(/\s+/) : [process.env.EM_ROUTINE_BIN || "em", "routine", "tick"];
    const [bin, ...args] = [...cmd, routine];
    const [run, runArgs] = detachedCommand(bin!, args);
    spawn(run, runArgs, { detached: true, stdio: "ignore" }).unref();
  } catch {
    // best-effort: ignore errors
  }
}
