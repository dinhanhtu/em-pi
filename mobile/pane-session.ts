// Ties a tmux pane to its omp process: working directory (project label) and
// session file.

import { readdirSync, readlinkSync } from "node:fs";
import { basename, join } from "node:path";
import type { OmpTarget } from "./detect.ts";
import { ProcessTree, listProcesses } from "./proctree.ts";
import { newestForCwd, readHeader, sessionsDir, type SessionInfo } from "./sessions.ts";
import type { PaneInfo } from "./panes.ts";

export async function ompPidFor(pane: PaneInfo, target: OmpTarget): Promise<number | null> {
  const tree = new ProcessTree(await listProcesses());
  return tree.findOmpDescendant(target.kind === "nested" ? target.jobPid : pane.pid);
}

function link(path: string): string | null {
  try {
    return readlinkSync(path);
  } catch {
    return null;
  }
}

/** Working directory of the omp process (nvim's can differ), else the pane's path. */
export async function projectCwd(pane: PaneInfo, target: OmpTarget | undefined): Promise<string> {
  const pid = target ? await ompPidFor(pane, target) : null;
  return (pid && link(`/proc/${pid}/cwd`)) || pane.cwd;
}

export const projectName = (cwd: string): string => basename(cwd) || cwd;

function openSessionFile(pid: number, dir: string): string | null {
  let fds: string[];
  try {
    fds = readdirSync(`/proc/${pid}/fd`);
  } catch {
    return null;
  }
  for (const fd of fds) {
    const target = link(join(`/proc/${pid}/fd`, fd));
    if (target?.startsWith(dir + "/") && target.endsWith(".jsonl")) return target;
  }
  return null;
}

/** Exact when omp holds its session file open; otherwise the newest session in the same directory. */
export async function sessionForPane(pane: PaneInfo, target: OmpTarget, dir = sessionsDir()): Promise<SessionInfo | null> {
  const pid = await ompPidFor(pane, target);
  if (pid) {
    const file = openSessionFile(pid, dir);
    if (file) {
      const info = await readHeader({ file, mtime: Date.now(), size: 0 });
      if (info) return info;
    }
  }
  return newestForCwd(await projectCwd(pane, target), dir);
}
