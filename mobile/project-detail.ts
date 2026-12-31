// What a project's row opens to on the Projects page: where its git stands, the panes working in it and its latest sessions,
// read when the row is tapped so the list itself stays one cheap folder scan.

import { join } from "node:path";
import { listAgySessions } from "./agy-sessions.ts";
import { listClaudeSessions } from "./claude-sessions.ts";
import { lastCommit } from "./git-ops.ts";
import { readStatusQuick } from "./git-run.ts";
import { listOmpSessions } from "./omp-subagents.ts";
import { insideOf } from "./projects.ts";
import { paneSnapshot } from "./snapshot.ts";

export interface ProjectGit {
  /** null on a detached HEAD. */
  branch: string | null;
  head: string | null;
  changed: number;
  ahead: number;
  behind: number;
  subject: string | null;
  at: number | null;
}
export interface ProjectPane {
  paneId: string;
  name: string;
  agent: string | null;
  status: string;
}
export interface ProjectSession {
  id: string;
  agent: "omp" | "claude" | "agy";
  title: string;
  updated: number;
}
export interface ProjectDetail {
  git: ProjectGit | null;
  panes: ProjectPane[];
  sessions: ProjectSession[];
}

export interface DetailDeps {
  git(dir: string): Promise<ProjectGit | null>;
  panes(): Promise<{ paneId: string; cwd: string; name?: string | null; windowName: string; command: string; agent: string | null; status: string }[]>;
  sessions(): Promise<(ProjectSession & { cwd: string; parent?: string })[]>;
}

/** Newest first and a handful: the row is a glance, the Sessions page has the rest. */
export const SESSIONS_SHOWN = 5;
/** Per agent, deep enough that a busy project still finds its own among every project's newest. */
const SESSIONS_READ = 300;

const real: DetailDeps = {
  async git(dir) {
    const s = await readStatusQuick(dir);
    if (!s) return null;
    const last = await lastCommit(dir).catch(() => null);
    return { branch: s.branch, head: s.head, changed: s.files.length, ahead: s.ahead, behind: s.behind, subject: last?.subject ?? null, at: last?.at ?? null };
  },
  panes: () => paneSnapshot(),
  async sessions() {
    const [omp, claude, agy] = await Promise.all([listOmpSessions(SESSIONS_READ), listClaudeSessions(SESSIONS_READ), listAgySessions(SESSIONS_READ)]);
    return [...omp.map((s) => ({ ...s, agent: "omp" as const })), ...claude, ...agy];
  },
};

export async function projectDetail(root: string, name: string, deps: DetailDeps = real): Promise<ProjectDetail> {
  const dir = join(root, name);
  const [git, panes, sessions] = await Promise.all([deps.git(dir).catch(() => null), deps.panes().catch(() => []), deps.sessions().catch(() => [])]);
  return {
    git,
    panes: panes.filter((p) => insideOf(p.cwd, dir)).map((p) => ({ paneId: p.paneId, name: p.name || p.windowName || p.command, agent: p.agent, status: p.status })),
    sessions: sessions
      .filter((s) => !s.parent && insideOf(s.cwd, dir))
      .sort((a, b) => b.updated - a.updated)
      .slice(0, SESSIONS_SHOWN)
      .map((s) => ({ id: s.id, agent: s.agent, title: s.title, updated: s.updated })),
  };
}
