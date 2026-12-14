// Project folders whose `.em/routines` `em` reads as well as its own (`em routine projects`). The phone adds and removes folders here,
// and offers the folders of open terminals as choices, so a routine can belong to a project without typing a path.

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type Done, em, fail } from "./routine-files.ts";
import { forgetKnownRoutines, knownRoutines } from "./routine-known.ts";
import { listPanes } from "./panes.ts";

/** A full path, as `em` takes it. */
export const isFolder = (s: unknown): s is string => typeof s === "string" && s.startsWith("/") && s.length <= 300 && !s.includes("\0");

const firstLine = (s: string): string => s.trim().split("\n")[0]?.slice(0, 200) || "`em` refused it.";

export async function addProject(folder: string): Promise<Done<{ folder: string }>> {
  if (!isFolder(folder)) return fail(400, "Name the project folder as a full path.");
  const r = await em(["projects", "add", folder]);
  if (r.code !== 0) return fail(422, firstLine(r.err || r.out));
  forgetKnownRoutines();
  return { ok: true, folder: r.out.replace(/^added: /, "").trim() };
}

export async function removeProject(folder: string): Promise<Done> {
  if (!isFolder(folder)) return fail(400, "Name the project folder as a full path.");
  const r = await em(["projects", "remove", folder]);
  if (r.code !== 0) return fail(404, "That folder is not on the list.");
  forgetKnownRoutines();
  return { ok: true };
}

/** The folder that holds the `.git` a terminal's folder is inside, so a terminal in `koufu-v1/cms` offers `koufu-v1`; null outside any repository. */
export function projectRoot(folder: string): string | null {
  for (let d = folder; d !== "/" && d !== "." && d !== ""; d = dirname(d)) if (existsSync(join(d, ".git"))) return d;
  return null;
}

/** The folder `em` runs in (the dashboard's, as the timer's): its `.em/routines` is always read, listed or not. */
export const currentFolder = (): string => process.env.PROJECT_ROOT || process.cwd();

/** What is listed now, the folder em always reads, and the repositories open terminals are in that could be added (not the home folder, not already read). */
export async function projectChoices(): Promise<{ current: string; projects: string[]; candidates: string[] }> {
  const { projects } = await knownRoutines();
  const current = currentFolder();
  const taken = new Set([...projects, current, homedir(), "/"]);
  const seen = new Set<string>();
  for (const p of await listPanes()) {
    const root = isFolder(p.cwd) ? projectRoot(p.cwd) : null;
    if (root && !taken.has(root)) seen.add(root);
  }
  return { current, projects, candidates: [...seen].sort().slice(0, 12) };
}
