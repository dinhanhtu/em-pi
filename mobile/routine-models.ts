// The models omp can use, for the "which model writes this" box: asked of omp itself (`omp models --json`), so the names are the ones
// `--model` accepts. The list is long and slow to build, so one answer is kept for a while.

import { execFile } from "node:child_process";
import { agyBin } from "./oneshot.ts";

const TTL_MS = 10 * 60_000;
let cached: { at: number; bin: string; models: string[] } | null = null;

/** A model name omp accepts on `--model` ("opus", "anthropic/claude-opus-5"); nothing that could read as another flag or a shell word. */
export const MODEL_RE = /^[A-Za-z0-9][\w./:@+-]{0,119}$/;

/** omp ships a built-in Bedrock catalog the person no longer uses; pickers must not offer it. */
const HIDDEN_PROVIDERS: Record<string, true> = { "amazon-bedrock": true, bedrock: true, "bedrock-mantle": true };

export function parseModels(raw: string): string[] | null {
  try {
    const list = (JSON.parse(raw) as { models?: { kind?: unknown; selector?: unknown }[] }).models;
    if (!Array.isArray(list)) return null;
    const names = list.filter((m) => m?.kind === "chat" && typeof m.selector === "string" && MODEL_RE.test(m.selector)).map((m) => m.selector as string);
    return [...new Set(names.filter((m) => !HIDDEN_PROVIDERS[m.split("/", 1)[0]!]))].sort();
  } catch {
    return null;
  }
}

/** What `agy models` prints is "<id>\t<label>" per line after a progress line; the ids come back as "agy/<id>", the name a planner picks agy by. */
export function parseAgyModels(raw: string): string[] {
  const ids = raw.split("\n").map((l) => l.split("\t")).filter((c) => c.length > 1 && MODEL_RE.test(c[0]!.trim())).map((c) => `agy/${c[0]!.trim()}`);
  return [...new Set(ids)];
}

let agyCached: { at: number; models: string[] } | null = null;

export async function agyModels(now = Date.now()): Promise<string[]> {
  if (agyCached && now - agyCached.at < TTL_MS) return agyCached.models;
  const raw = await new Promise<string>((resolve) => {
    const child = execFile(agyBin(), ["models"], { timeout: 30_000, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? "" : String(out)));
    child.stdin?.end();
  });
  const models = parseAgyModels(raw);
  if (models.length) agyCached = { at: now, models };
  return models;
}

export async function ompModels(now = Date.now()): Promise<string[]> {
  const bin = process.env.EM_ROUTINE_OMP_BIN || "omp";
  if (cached && cached.bin === bin && now - cached.at < TTL_MS) return cached.models;
  const raw = await new Promise<string>((resolve) => {
    const child = execFile(bin, ["models", "--json"], { timeout: 30_000, maxBuffer: 8 << 20 }, (err, out) => resolve(err ? "" : String(out)));
    child.stdin?.end();
  });
  const models = parseModels(raw);
  // A failed ask is not kept: the next look tries again, and the box still works as a free-text field meanwhile.
  if (models) cached = { at: now, bin, models };
  return models ?? [];
}
