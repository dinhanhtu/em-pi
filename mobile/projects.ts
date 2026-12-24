// The project folders (and the repos one level inside them) under ~/Develop (or EM_PI_PROJECTS_DIR), and opening one in a new rex window (tmux when rex is not running) so an agent can be
// started there from the dashboard (the pane then shows the open-an-agent buttons, like any shell pane).

import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { $ } from "bun";
import { backend, listPanes, spawnShell, type Backend, type PaneInfo } from "./panes.ts";
import { rexOpen } from "./rex-open.ts";
import { rexInstalled, rexWaitListed } from "./rex.ts";
import { ensureServer } from "./tmux-server.ts";

export interface Project {
  name: string;
  git: boolean;
  open: number; // panes with a shell or agent already working in it
}

export const projectsRoot = (): string => process.env.EM_PI_PROJECTS_DIR?.trim() || join(homedir(), "Develop");

/** One folder name: no path, no hidden folders. */
export const isProjectName = (name: unknown): name is string =>
  typeof name === "string" && name !== "" && name.length <= 200 && !name.startsWith(".") && !/[/\\\0]/.test(name);

/** A top-level folder, or `folder/sub` one level down (a repo inside a folder that is not one itself). */
export const isProjectPath = (name: unknown): name is string => typeof name === "string" && name.split("/").length <= 2 && name.split("/").every(isProjectName);

const isDir = (path: string): boolean => {
  try {
    return statSync(path).isDirectory(); // a symlink to a folder counts
  } catch {
    return false;
  }
};

/** Relative project path (`repo` or `parent/repo`) when `cwd` is inside `root`, else null. A cwd deeper than a
 * project path (a subfolder, or one under `.worktrees`) names the folder holding it: the Console page reads this to
 * open its shell, and a null here made the page guess the last folder of the path, which the open route 404s.
 * Candidates are checked on disk like listProjects: `parent/repo` only with a git folder, else the top-level one. */
export function projectPathIn(root: string, cwd: string): string | null {
  const rel = relative(root, cwd).replaceAll("\\", "/");
  if (!rel.startsWith("..") && isProjectPath(rel)) return rel;
  const segments = rel.split("/").filter(Boolean);
  if (!isProjectName(segments[0])) return null;
  if (segments[1] && isProjectName(segments[1]) && existsSync(join(root, segments[0], segments[1], ".git"))) return `${segments[0]}/${segments[1]}`;
  return isDir(join(root, segments[0])) ? segments[0] : null;
}

export const insideOf = (cwd: string, dir: string): boolean => cwd === dir || cwd.startsWith(`${dir}/`);

export function listProjects(root: string, panes: PaneInfo[]): Project[] {
  let names: string[];
  try {
    names = readdirSync(root);
  } catch {
    return [];
  }
  const hasGit = (dir: string): boolean => existsSync(join(dir, ".git"));
  const folders = names.filter((n) => isProjectName(n) && isDir(join(root, n)));
  // One level down only: a folder of repos (Hyprland/NixOS-Hyprland) lists each repo, without walking whole trees.
  const subRepos = folders.flatMap((parent) => {
    try {
      return readdirSync(join(root, parent)).filter((n) => isProjectName(n) && n !== "node_modules" && isDir(join(root, parent, n)) && hasGit(join(root, parent, n))).map((n) => `${parent}/${n}`);
    } catch {
      return [];
    }
  });
  return [...folders, ...subRepos]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((name) => {
      const dir = join(root, name);
      return { name, git: hasGit(dir), open: panes.filter((p) => insideOf(p.cwd, dir)).length };
    });
}

/** The tmux session you are looking at (the most recently active client), else the first one; null when tmux has none. */
export async function pickSession(): Promise<string | null> {
  const clients = await $`tmux list-clients -F ${"#{client_activity} #{session_name}"}`.nothrow().quiet();
  const newest = clients.stdout.toString("utf8").split("\n").filter(Boolean).map((l) => l.split(" ")).sort((a, b) => Number(b[0]) - Number(a[0]))[0];
  if (newest?.[1]) return newest[1];
  const sessions = await $`tmux list-sessions -F ${"#{session_name}"}`.nothrow().quiet();
  return sessions.stdout.toString("utf8").split("\n").find(Boolean) ?? null;
}

export type Opened = { ok: true; paneId: string } | { ok: false; error: string; status: number };

/** Where a new pane lands: a live rex server wins, else the fallback backend (tmux, or this process when there is none). */
export type OpenTarget = "rex" | Backend;

/** Pure: the destination given whether rex is live and what the fallback backend is. */
export const openTargetOf = (rexIsLive: boolean, fallback: Backend): OpenTarget => (rexIsLive ? "rex" : fallback);

/** Ask the host where the next opened pane will go, so the phone can say so before a tap. */
export const openTarget = async (): Promise<OpenTarget> => openTargetOf(rexInstalled(), backend());

/** A new tmux window in `session` (none: a new session) started in the project, left unselected so nobody's screen jumps. */
export async function openProject(root: string, name: unknown, session: string | null): Promise<Opened> {
  if (!isProjectPath(name)) return { ok: false, error: "Not a project name.", status: 400 };
  const dir = join(root, name);
  if (!isDir(dir)) return { ok: false, error: "No such project folder.", status: 404 };
  return openWindow(dir, name, session);
}

/** A new pane named `name`, started in the existing folder `dir`, left unselected: a rex window while a rex server runs, else a tmux window, or a pty pane with no tmux. */
export async function openWindow(dir: string, name: string, session: string | null): Promise<Opened> {
  const inRex = await rexOpen(dir, name);
  if (inRex) {
    await rexWaitListed(inRex);
    return { ok: true, paneId: inRex };
  }
  if (backend() === "pty") {
    const paneId = spawnShell(dir, name);
    return paneId ? { ok: true, paneId } : { ok: false, error: "Could not start a shell in this dashboard's process.", status: 502 };
  }
  const fmt = "#{pane_id}";
  if (!session) {
    // No server yet: start it headless in its own unit, not as a child of this process, which a restart would take down.
    const up = await ensureServer();
    if (!up.ok) return { ok: false, error: up.error, status: 502 };
  }
  const res = session
    ? await $`tmux new-window -d -P -F ${fmt} -t ${`${session}:`} -c ${dir} -n ${name}`.nothrow().quiet()
    : await $`tmux new-session -d -P -F ${fmt} -c ${dir} -n ${name}`.nothrow().quiet();
  const paneId = res.stdout.toString("utf8").trim();
  if (res.exitCode !== 0 || !paneId) return { ok: false, error: `tmux could not open it: ${res.stderr.toString("utf8").trim() || "failed"}`, status: 502 };
  return { ok: true, paneId };
}

export const projectList = async (): Promise<Project[]> => listProjects(projectsRoot(), await listPanes());
