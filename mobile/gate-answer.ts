// Answering a gate: validate it is open and the reply fits, then rewrite the file atomically (other fields are kept).

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { capGate, type ClientGate, type GateFile, gatesDir, parseGateFile } from "./gates.ts";

export type AnswerResult =
  | { ok: true; gate: ClientGate }
  | { ok: false; status: 404 | 409 | 400; error: string };

const ID_RE = /^[A-Za-z0-9._@:-]{1,120}$/;
const DEFAULT_MAX = 2000;

function open(id: string, dir: string, now: Date): { g: GateFile; path: string } | { ok: false; status: 404 | 409; error: string } {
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
  return { g, path };
}

function save(g: GateFile, path: string, dir: string, answer: GateFile["answer"]): AnswerResult {
  const answered: GateFile = { ...g, status: "answered", answer };
  mkdirSync(dir, { recursive: true });
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(answered, null, 2), { mode: 0o600 });
  renameSync(tmp, path);
  return { ok: true, gate: capGate(answered) };
}

/** Answers a question by choosing: the ids must be options, at least `min`, one unless the gate is `multi`. */
export function answerGate(id: string, selected: string[], by: string, dir = gatesDir(), now = new Date()): AnswerResult {
  const o = open(id, dir, now);
  if ("ok" in o) return o;
  const { g, path } = o;
  if (g.input === "text") return { ok: false, status: 400, error: "this question is answered by typing" };
  if (!Array.isArray(selected)) return { ok: false, status: 400, error: "selected must be an array" };
  const optionIds = new Set(g.options.map((x) => x.id));
  if (selected.some((s) => typeof s !== "string" || !optionIds.has(s))) return { ok: false, status: 400, error: "unknown option id" };
  if (new Set(selected).size !== selected.length) return { ok: false, status: 400, error: "duplicate option" };
  if (selected.length < g.min) return { ok: false, status: 400, error: `at least ${g.min} required` };
  if (!g.multi && selected.length > 1) return { ok: false, status: 400, error: "only one option allowed" };
  return save(g, path, dir, { selected, by, at: now.toISOString() });
}

/** Answers a text question: trimmed, between `min` and `max` characters (`max` defaults to 2000). */
export function answerGateText(id: string, text: string, by: string, dir = gatesDir(), now = new Date()): AnswerResult {
  const o = open(id, dir, now);
  if ("ok" in o) return o;
  const { g, path } = o;
  if (g.input !== "text") return { ok: false, status: 400, error: "this question is answered by choosing" };
  if (typeof text !== "string") return { ok: false, status: 400, error: "text must be a string" };
  const t = text.trim();
  const n = [...t].length;
  const max = g.max ?? DEFAULT_MAX;
  if (n < g.min) return { ok: false, status: 400, error: `type at least ${g.min} character${g.min === 1 ? "" : "s"}` };
  if (n > max) return { ok: false, status: 400, error: `at most ${max} characters (${n} typed)` };
  return save(g, path, dir, { selected: [], text: t, by, at: now.toISOString() });
}
