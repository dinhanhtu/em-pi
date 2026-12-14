// Process-tree helpers, used to find an `omp` process nested inside a
// tmux pane's `nvim` even though tmux itself can't see past `nvim` (nvim
// owns its own internal pty for `:terminal` buffers, invisible to
// `pane_current_command`).

import { $ } from "bun";
import { readlinkSync } from "node:fs";
import type { PaneInfo } from "./panes.ts";

export interface ProcInfo {
  pid: number;
  ppid: number;
  comm: string;
}

export async function listProcesses(): Promise<ProcInfo[]> {
  const res = await $`ps -eo pid,ppid,comm --no-headers`.nothrow().quiet();
  if (res.exitCode !== 0) return [];
  return res.stdout
    .toString("utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      const trimmed = line.trim();
      const [pidStr, ppidStr, ...commParts] = trimmed.split(/\s+/);
      return { pid: Number(pidStr), ppid: Number(ppidStr), comm: commParts.join(" ") };
    });
}

export class ProcessTree {
  private readonly byPid: Map<number, ProcInfo>;
  private readonly childrenOf: Map<number, number[]>;

  constructor(processes: ProcInfo[]) {
    this.byPid = new Map(processes.map((p) => [p.pid, p]));
    this.childrenOf = new Map();
    for (const p of processes) {
      const list = this.childrenOf.get(p.ppid) ?? [];
      list.push(p.pid);
      this.childrenOf.set(p.ppid, list);
    }
  }

  /** True if `ancestorPid` appears anywhere in `pid`'s parent chain (inclusive of pid itself). */
  isAncestor(ancestorPid: number, pid: number): boolean {
    let cur = this.byPid.get(pid);
    let hops = 0;
    while (cur && hops < 128) {
      if (cur.pid === ancestorPid) return true;
      if (cur.ppid === cur.pid) break; // reached pid 1 or a self-parented root
      cur = this.byPid.get(cur.ppid);
      hops++;
    }
    return false;
  }

  /**
   * Depth-first search from `rootPid` (inclusive) for a descendant whose
   * comm is exactly "omp" — excludes omp's own internal children (e.g. the
   * daemon/broker subprocess, which sets its comm to "omp daemon brok...")
   * since those aren't a second interactive session.
   */
  findOmpDescendant(rootPid: number): number | null {
    const stack = [rootPid];
    const seen = new Set<number>();
    while (stack.length > 0) {
      const pid = stack.pop()!;
      if (seen.has(pid)) continue;
      seen.add(pid);
      if (this.byPid.get(pid)?.comm === "omp") return pid;
      for (const child of this.childrenOf.get(pid) ?? []) stack.push(child);
    }
    return null;
  }

  /** Command name of the first child of the first process at or under `rootPid` named `comm`, else null. */
  childCommOf(rootPid: number, comm: string): string | null {
    const stack = [rootPid];
    const seen = new Set<number>();
    while (stack.length > 0) {
      const pid = stack.pop()!;
      if (seen.has(pid)) continue;
      seen.add(pid);
      if (this.byPid.get(pid)?.comm === comm) {
        const child = this.childrenOf.get(pid)?.[0];
        return child === undefined ? null : (this.byPid.get(child)?.comm ?? null);
      }
      for (const child of this.childrenOf.get(pid) ?? []) stack.push(child);
    }
    return null;
  }
}

/** Working directory of the `comm` process under this pane, else the pane's own cwd. */
export async function agentCwdForPane(pane: PaneInfo, comm: string): Promise<string> {
  const processes = await listProcesses();
  const tree = new ProcessTree(processes);
  const proc = processes.find((p) => p.comm === comm && tree.isAncestor(pane.pid, p.pid));
  if (proc) {
    try {
      return readlinkSync(`/proc/${proc.pid}/cwd`);
    } catch {}
  }
  return pane.cwd;
}
