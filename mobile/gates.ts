// Gate files written by `em routine`: open decision points that need a human answer.
// The gate file is the whole interface: the engine writes them open, the phone answers them atomically.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

export interface GateOption {
  id: string;
  label: string;
  detail?: string;
}

export interface GateAnswer {
  selected: string[];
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

function capGate(g: GateFile): ClientGate {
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
    created: g.created,
    expires: g.expires,
    status: g.status,
    answer: g.answer,
  };
}

/** All valid gates from `dir`: open ones newest-created first, then 10 most-recent non-open ones. */
export function listGates(dir = gatesDir()): ClientGate[] {
  if (!existsSync(dir)) return [];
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
    gates.push(capGate(g));
  }
  const open = gates.filter((g) => g.status === "open").sort((a, b) => b.created.localeCompare(a.created));
  const done = gates
    .filter((g) => g.status !== "open")
    .sort((a, b) => (b.answer?.at ?? b.created).localeCompare(a.answer?.at ?? a.created))
    .slice(0, 10);
  return [...open, ...done];
}

export type AnswerResult =
  | { ok: true; gate: ClientGate }
  | { ok: false; status: 404 | 409 | 400; error: string };

/** Atomically answers a gate: validates it is open, validates the selection, then rewrites the file. */
export function answerGate(
  id: string,
  selected: string[],
  by: string,
  dir = gatesDir(),
  now = new Date(),
): AnswerResult {
  if (!ID_RE.test(id)) return { ok: false, status: 404, error: "unknown gate" };
  const path = join(dir, `${id}.json`);
  let raw: string;
  try {
    raw = readFileSync(path, "utf8");
  } catch {
    return { ok: false, status: 404, error: "unknown gate" };
  }
  const g = parseGateFile(raw, id);
  if (!g) return { ok: false, status: 404, error: "unknown gate" };
  if (g.status !== "open") return { ok: false, status: 409, error: "not open" };
  if (g.expires) {
    const exp = new Date(g.expires);
    if (!Number.isNaN(exp.getTime()) && now >= exp) return { ok: false, status: 409, error: "expired" };
  }

  if (!Array.isArray(selected)) return { ok: false, status: 400, error: "selected must be an array" };
  const optionIds = new Set(g.options.map((o) => o.id));
  if (selected.some((s) => typeof s !== "string" || !optionIds.has(s)))
    return { ok: false, status: 400, error: "unknown option id" };
  if (new Set(selected).size !== selected.length) return { ok: false, status: 400, error: "duplicate option" };
  if (selected.length < g.min) return { ok: false, status: 400, error: `at least ${g.min} required` };
  if (!g.multi && selected.length > 1) return { ok: false, status: 400, error: "only one option allowed" };

  const answered: GateFile = { ...g, status: "answered", answer: { selected, by, at: now.toISOString() } };
  mkdirSync(dir, { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(answered, null, 2), { mode: 0o600 });
  renameSync(tmp, path);
  return { ok: true, gate: capGate(answered) };
}

/** Best-effort: spawns `em routine tick <routine>` detached; ignores errors, never waits. */
export function tickRoutine(routine: string): void {
  try {
    const cmd = process.env.EM_ROUTINE_TICK ? process.env.EM_ROUTINE_TICK.split(/\s+/) : ["em", "routine", "tick"];
    const [bin, ...args] = [...cmd, routine];
    spawn(bin!, args, { detached: true, stdio: "ignore" }).unref();
  } catch {
    // best-effort: ignore errors
  }
}
