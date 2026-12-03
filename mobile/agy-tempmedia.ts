// agy copies images it views and browser screenshots into brain/<id>/.tempmediaStorage as
// media_<conversation>_<epoch ms>.<ext>, but the transcript never names them. They are tied
// to steps by time: a copy is made within a second of the step that produced it.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isMediaPath } from "./agy-media.ts";
import { agyDir, transcriptPath } from "./agy-sessions.ts";

interface Step {
  index: number;
  type: string;
  at: number; // unix seconds
  viewsOwnImage: boolean; // a view_file call whose image the transcript already previews
}

const MEDIA_FILE = /^media_.*_(\d+)\.(?:png|jpe?g|webp|gif)$/i;
const TTL_MS = 5000;
const cache = new Map<string, { at: number; sig: string; index: Map<number, string[]> }>();

const unwrap = (v: unknown): string => {
  if (typeof v !== "string") return "";
  try {
    const inner: unknown = JSON.parse(v);
    return typeof inner === "string" ? inner : v;
  } catch {
    return v;
  }
};

function readSteps(file: string, id: string): Step[] {
  const steps: Step[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.startsWith("{")) continue;
    try {
      const o = JSON.parse(line) as { step_index?: number; type?: string; created_at?: string; tool_calls?: { name: string; args?: Record<string, unknown> }[] };
      const at = o.created_at ? Date.parse(o.created_at) / 1000 : NaN;
      if (o.step_index === undefined || !o.type || !Number.isFinite(at)) continue;
      const viewsOwnImage = (o.tool_calls ?? []).some((tc) => tc.name === "view_file" && isMediaPath(id, unwrap(tc.args?.AbsolutePath)));
      steps.push({ index: o.step_index, type: o.type, at, viewsOwnImage });
    } catch {
      // A damaged line costs one step, not the index.
    }
  }
  return steps;
}

/** The step a copy at `ms` belongs to: the file viewed, else a tool result, else the call that took it. */
function stepFor(ms: number, steps: Step[], byIndex: Map<number, Step>): Step | null {
  const sec = Math.floor(ms / 1000);
  const near = steps.filter((s) => s.at === sec || s.at === sec - 1);
  const pick = (type: string, last: boolean) => {
    const of = near.filter((s) => s.type === type);
    return (last ? of[of.length - 1] : of[0]) ?? null;
  };
  const chosen = pick("VIEW_FILE", true) ?? pick("GENERIC", true) ?? near.find((s) => s.type === "PLANNER_RESPONSE") ?? null;
  // The call that viewed an image already shows the original next to it: do not show the copy as well.
  if (chosen?.type === "VIEW_FILE" && byIndex.get(chosen.index - 1)?.viewsOwnImage) return null;
  return chosen;
}

/** Step index to the copied images (absolute paths) belonging to it. */
export function tempMediaIndex(id: string, root = agyDir(), now = Date.now()): Map<number, string[]> {
  const dir = join(root, "brain", id, ".tempmediaStorage");
  const key = `${root}:${id}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.index;
  const transcript = transcriptPath(root, id);
  const index = new Map<number, string[]>();
  if (!existsSync(dir) || !existsSync(transcript)) return index;
  const sig = `${statSync(dir).mtimeMs}:${statSync(transcript).mtimeMs}:${statSync(transcript).size}`;
  if (hit?.sig === sig) {
    hit.at = now;
    return hit.index;
  }
  const steps = readSteps(transcript, id);
  const byIndex = new Map(steps.map((s) => [s.index, s]));
  const copies = readdirSync(dir).flatMap((name) => {
    const ms = Number(MEDIA_FILE.exec(name)?.[1]);
    return ms ? [{ ms, path: join(dir, name) }] : [];
  });
  for (const { ms, path } of copies.sort((a, b) => a.ms - b.ms)) {
    const step = stepFor(ms, steps, byIndex);
    if (step) index.set(step.index, [...(index.get(step.index) ?? []), path]);
  }
  cache.set(key, { at: now, sig, index });
  return index;
}
