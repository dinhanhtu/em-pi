// Choosing among the options a routine file declares (which model a run uses). The choice is stored by `em routine option`, which
// checks it again; here it is only passed on when the routine and its option exist and the value is one of the choices em listed.

import { execFile } from "node:child_process";
import { forgetKnownRoutines, knownRoutines, listUnavailable } from "./routine-known.ts";
import { NAME_RE } from "./routine-runs.ts";
import type { Done } from "./routine-files.ts";

export async function setRoutineOption(name: string, key: unknown, value: unknown): Promise<Done> {
  if (!NAME_RE.test(name) || typeof key !== "string" || typeof value !== "string") return { ok: false, status: 400, error: "bad option" };
  const known = await knownRoutines();
  if (listUnavailable(known)) return { ok: false, status: 503, error: "`em` could not list its routines just now." };
  const option = known.routines.find((r) => r.name === name)?.options.find((o) => o.key === key);
  if (!option) return { ok: false, status: 404, error: "No such option." };
  if (!option.choices.includes(value)) return { ok: false, status: 400, error: `${value} is not one of: ${option.choices.join(", ")}.` };
  return new Promise((done) => {
    execFile(process.env.EM_ROUTINE_BIN || "em", ["routine", "option", name, `${key}=${value}`], { timeout: 10_000 }, (err, _out, stderr) => {
      forgetKnownRoutines(); // the card shows the new value on its next look
      done(err ? { ok: false, status: 500, error: String(stderr || err.message).trim().slice(0, 300) } : { ok: true });
    });
  });
}
