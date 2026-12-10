// What the steps of one routine run printed, read from the run's state file on demand. The list the phone polls carries no output
// (a run can hold 64 KB per step); this is asked for when a card's Output is opened. Secrets are already removed by the engine.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import { NAME_RE } from "./routine-runs.ts";

export const MAX_OUTPUT_CHARS = 4000;
const KEY_RE = /^[A-Za-z0-9._@#:-]{1,80}$/;

export interface StepOutput {
  id: string;
  status: string;
  /** The end of what the step produced (the end is what a long agent run is judged by). */
  text: string;
  truncated: boolean;
}

/** The engine's file names keep only letters, digits and - _ @ .; the rest becomes _. */
const filePart = (s: string): string => s.replace(/[^A-Za-z0-9\-_@.]/g, "_");

function shown(s: Record<string, unknown>): string {
  const parts: string[] = [];
  if (s.out !== undefined && s.out !== null) parts.push(typeof s.out === "string" ? s.out : JSON.stringify(s.out, null, 2));
  if (typeof s.text === "string" && s.text) parts.push(s.text);
  return parts.join("\n").trim();
}

/** The steps that printed something, in the order they ran; null when there is no such run. */
export function runOutput(routine: string, key: string, dir = routinesStateDir()): StepOutput[] | null {
  if (!NAME_RE.test(routine) || !KEY_RE.test(key)) return null;
  try {
    const o = JSON.parse(readFileSync(join(dir, "runs", routine, `${filePart(key)}.json`), "utf8")) as { steps?: Record<string, Record<string, unknown>> };
    return Object.entries(o.steps ?? {})
      .filter(([, s]) => typeof s?.status === "string")
      .sort(([a, x], [b, y]) => String(x.started ?? "~").localeCompare(String(y.started ?? "~")) || a.localeCompare(b))
      .slice(0, 120)
      .flatMap(([id, s]) => {
        const text = shown(s);
        return text ? [{ id: id.slice(0, 80), status: s.status as string, text: text.slice(-MAX_OUTPUT_CHARS), truncated: text.length > MAX_OUTPUT_CHARS }] : [];
      });
  } catch {
    return null;
  }
}
