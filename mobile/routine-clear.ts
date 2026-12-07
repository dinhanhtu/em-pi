// Clearing the run history of a routine that no longer exists (its file was removed or renamed): its card would otherwise stay
// on the phone for ever, with nothing to edit. A routine `em` lists is never cleared here, and neither is one that is running.

import { rmSync } from "node:fs";
import { join } from "node:path";
import { listUnavailable, knownRoutines } from "./routine-known.ts";
import { NAME_RE, listRoutineRuns } from "./routine-runs.ts";
import { routinesStateDir } from "./gates.ts";
import type { Done } from "./routine-files.ts";

export async function clearRuns(name: string): Promise<Done> {
  if (!NAME_RE.test(name)) return { ok: false, status: 400, error: "bad routine name" };
  const known = await knownRoutines();
  // An `em` that could not answer lists nothing, which would make every routine look gone.
  if (listUnavailable(known)) return { ok: false, status: 503, error: "`em` could not list its routines just now." };
  if (known.routines.some((r) => r.name === name)) return { ok: false, status: 409, error: "That routine still exists." };
  const latest = listRoutineRuns().find((r) => r.routine === name);
  if (latest?.status === "running" || latest?.status === "waiting") return { ok: false, status: 409, error: "Stop its run first." };
  rmSync(join(routinesStateDir(), "runs", name), { recursive: true, force: true });
  return { ok: true };
}
