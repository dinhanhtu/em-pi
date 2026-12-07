// Reading, editing and creating routine files from the phone. The files are what `em routine` runs, so a save is only accepted
// after `em routine validate` has read the new text, and only for a file `em` itself listed (a routine, or a file it could not load):
// a client never names a path of its own. The previous text is kept beside the file as `<name>.prev`.

import { execFile } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { forgetKnownRoutines, knownRoutines } from "./routine-known.ts";
import { listRoutineRuns } from "./routine-runs.ts";

export const MAX_ROUTINE_BYTES = 64 * 1024;
export const EXAMPLES = ["jira-triage", "task-board"] as const;
type Fail = { ok: false; status: number; error: string };
export type Done<T = object> = ({ ok: true } & T) | Fail;

const bin = (): string => process.env.EM_ROUTINE_BIN || "em";
export const fail = (status: number, error: string): Fail => ({ ok: false, status, error });

export function em(args: string[]): Promise<{ code: number; out: string; err: string }> {
  return new Promise((done) => {
    execFile(bin(), ["routine", ...args], { timeout: 15_000, maxBuffer: 256 * 1024 }, (e, out, err) => done({ code: e ? ((e as { code?: unknown }).code as number | undefined) ?? 1 : 0, out: String(out), err: String(err) }));
  });
}

/** The routine this file defines, `null` for a file `em` could not load, `undefined` when `em` did not list it. */
async function listed(file: string): Promise<{ name: string | null } | undefined> {
  const k = await knownRoutines();
  const r = k.routines.find((x) => x.file === file);
  if (r) return { name: r.name };
  return k.errors.some((e) => e.file === file) ? { name: null } : undefined;
}

export async function readRoutineFile(file: string): Promise<Done<{ yaml: string }>> {
  if (!(await listed(file))) return fail(404, "That routine file is not one `em` lists.");
  try {
    return { ok: true, yaml: readFileSync(file, "utf8") };
  } catch (err) {
    return fail(500, `Could not read it: ${(err as Error).message}`);
  }
}

/** Asks `em` to read `yaml`: the routine's name when it is a valid routine, or why not. */
export async function validated(yaml: string): Promise<Done<{ name: string; summary: string }>> {
  const dir = mkdtempSync(join(tmpdir(), "routine-"));
  const tmp = join(dir, "check.yml");
  try {
    writeFileSync(tmp, yaml, { mode: 0o600 });
    const r = await em(["validate", tmp]);
    if (r.code !== 0) return fail(422, (r.err || r.out).replaceAll(tmp, "the file").trim().slice(0, 400) || "em could not read it.");
    const name = r.out.match(/^ok: (\S+)/)?.[1];
    return name ? { ok: true, name, summary: r.out.split("\n")[0]!.slice(0, 200) } : fail(502, "Unexpected answer from `em routine validate`.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function replace(file: string, yaml: string): void {
  if (existsSync(file)) copyFileSync(file, `${file}.prev`);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, yaml, { mode: 0o600 });
  renameSync(tmp, file);
  forgetKnownRoutines();
}

/** Everything a save is held to, without writing: `em`'s own summary ("ok: nightly (3 steps)") or the reason it would be refused. */
export async function checkRoutineFile(file: string, yaml: string): Promise<Done<{ summary: string }>> {
  const known = await listed(file);
  if (!known) return fail(404, "That routine file is not one `em` lists.");
  if (Buffer.byteLength(yaml) > MAX_ROUTINE_BYTES) return fail(413, "A routine file is at most 64 KB.");
  const v = await validated(yaml);
  if (!v.ok) return v;
  // Runs, pauses and the phone's cards are keyed by the name: a rename would orphan them.
  if (known.name && v.name !== known.name) return fail(422, `The name has to stay ${known.name}.`);
  return { ok: true, summary: v.summary };
}

export async function saveRoutineFile(file: string, yaml: string): Promise<Done> {
  const c = await checkRoutineFile(file, yaml);
  if (!c.ok) return c;
  replace(file, yaml);
  return { ok: true };
}

/** Takes a routine out of service by renaming its file to `<file>.deleted` (em reads only .yml), so a mistaken tap can be undone from a terminal. */
export async function deleteRoutineFile(file: string): Promise<Done> {
  const known = await listed(file);
  if (!known) return fail(404, "That routine file is not one `em` lists.");
  const latest = known.name ? listRoutineRuns().find((r) => r.routine === known.name) : undefined;
  if (latest?.status === "running" || latest?.status === "waiting") return fail(409, "Stop its run first.");
  try {
    renameSync(file, `${file}.deleted`);
  } catch (err) {
    return fail(500, `Could not remove it: ${(err as Error).message}`);
  }
  forgetKnownRoutines();
  return { ok: true };
}

const personalDir = (): string => process.env.EM_ROUTINES_DIR || join(homedir(), ".config", "em", "routines");

/** Removed routine files (`<name>.yml.deleted`) in the folders `em` reads routines from; only these can be put back. */
export async function removedRoutines(): Promise<string[]> {
  const k = await knownRoutines();
  const dirs = new Set([personalDir(), ...[...k.routines.map((r) => r.file), ...k.errors.map((e) => e.file)].filter(Boolean).map((f) => dirname(f))]);
  const found: string[] = [];
  for (const dir of dirs) {
    try {
      for (const f of readdirSync(dir)) if (f.endsWith(".yml.deleted")) found.push(join(dir, f));
    } catch {
      // a folder that is not there has nothing removed
    }
  }
  return found.sort().slice(0, 30);
}

/** Puts a removed file back under its own name, unless something already has it. */
export async function restoreRoutine(file: string): Promise<Done> {
  if (!(await removedRoutines()).includes(file)) return fail(404, "That is not a removed routine.");
  const back = file.slice(0, -".deleted".length);
  if (existsSync(back)) return fail(409, "A routine file with that name exists already.");
  renameSync(file, back);
  forgetKnownRoutines();
  return { ok: true };
}

const NEW_NAME = /^[A-Za-z0-9_-]{1,64}$/;

/** A new routine in the personal folder: `em`'s example of that name, or the given text once `em` has read it (it has to be named `name`). */
export async function createRoutine(name: string, from: { example: string } | { yaml: string }): Promise<Done<{ file: string }>> {
  if (!NEW_NAME.test(name)) return fail(400, "A name is letters, digits, - and _ (up to 64).");
  if ("example" in from && !(EXAMPLES as readonly string[]).includes(from.example)) return fail(400, "Unknown example.");
  if ("yaml" in from && Buffer.byteLength(from.yaml) > MAX_ROUTINE_BYTES) return fail(413, "A routine file is at most 64 KB.");
  const dir = personalDir();
  const file = join(dir, `${name}.yml`);
  if (existsSync(file) || (await knownRoutines()).routines.some((r) => r.name === name)) return fail(409, `A routine called ${name} already exists.`);
  let yaml: string;
  if ("yaml" in from) {
    const v = await validated(from.yaml);
    if (!v.ok) return v;
    if (v.name !== name) return fail(422, `The routine has to be named ${name}.`);
    yaml = from.yaml;
  } else {
    const r = await em(["example", from.example]);
    if (r.code !== 0 || !r.out.trim()) return fail(502, "`em` could not print the example (is it the new build?).");
    yaml = r.out.replace(/^name: .*$/m, `name: ${name}`);
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, yaml, { mode: 0o600, flag: "wx" });
  forgetKnownRoutines();
  return { ok: true, file };
}
