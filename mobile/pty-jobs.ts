// The process side of a pty pane: which job the pane is running (its deepest descendant, so `bash` that typed `omp`
// reports `omp`), and how to stop that job together with everything it started. Kept apart from pty.ts, which holds the
// panes and their screens, so each file stays readable.
import { readFileSync } from "node:fs";
import { agentCommands } from "./agents.ts";
import { listProcesses } from "./proctree.ts";

/** Alive and not a zombie: a killed process whose parent has not reaped it yet still answers signal 0. */
export const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
  try {
    return !/^\d+ \(.*\) Z/.test(readFileSync(`/proc/${pid}/stat`, "utf8"));
  } catch {
    return false;
  }
};

const signal = (pid: number, sig: NodeJS.Signals): void => {
  try {
    process.kill(pid, sig);
  } catch {
    // raced with its own exit
  }
};

export interface Proc {
  pid: number;
  ppid: number;
  comm: string;
}

interface Maps {
  procs: Proc[];
  kids: Map<number, number[]>;
  comm: Map<number, string>;
}

async function maps(): Promise<Maps> {
  const procs = await listProcesses();
  const kids = new Map<number, number[]>();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p.pid]);
  return { procs, kids, comm: new Map(procs.map((p) => [p.pid, p.comm])) };
}

/** The process a pane reports: the shallowest agent in its subtree, else its deepest descendant. omp starts helpers of
 * its own below it (`omp` then `em`), so the deepest alone would name the helper instead of the agent the user ran. */
export function pickProcess(procs: Proc[], root: number, agents = agentCommands()): number {
  const kids = new Map<number, number[]>();
  const comm = new Map<number, string>();
  for (const p of procs) {
    comm.set(p.pid, p.comm);
    kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p.pid]);
  }
  const queue = [root];
  while (queue.length > 0) {
    const pid = queue.shift()!;
    if (pid !== root && agents.includes(comm.get(pid) ?? "")) return pid;
    queue.push(...(kids.get(pid) ?? []));
  }
  let pid = root;
  for (let hops = 0; hops < 16; hops++) {
    const child = kids.get(pid)?.[0];
    if (child === undefined) break;
    pid = child;
  }
  return pid;
}

/** The command each pane's pty child is running, in one pass over the process table. */
export async function foregrounds(rootPids: number[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  if (rootPids.length === 0) return out;
  const m = await maps();
  for (const root of rootPids) {
    const name = m.comm.get(pickProcess(m.procs, root));
    if (name) out.set(root, name);
  }
  return out;
}

/** A process and everything under it: what a close has to take down, since a pty pane has no process group of its own. */
async function subtree(pid: number): Promise<number[]> {
  const { kids } = await maps();
  const all: number[] = [];
  const stack = [pid];
  while (stack.length > 0) {
    const at = stack.pop()!;
    if (all.includes(at)) continue;
    all.push(at);
    for (const c of kids.get(at) ?? []) stack.push(c);
  }
  return all;
}

/** Stops a process and the tree under it: SIGTERM, then SIGKILL after 3 s for whatever is left. */
export async function stopJob(pid: number): Promise<boolean> {
  if (pid <= 1 || pid === process.pid) return false;
  const pids = await subtree(pid);
  signal(pid, "SIGTERM");
  for (let waited = 0; waited < 3000 && alive(pid); waited += 100) await Bun.sleep(100);
  for (const p of pids) if (p > 1 && p !== process.pid && alive(p)) signal(p, "SIGKILL");
  for (let waited = 0; waited < 1000 && alive(pid); waited += 50) await Bun.sleep(50);
  return !alive(pid);
}

export interface Job {
  pid: number;
  /** The job is the pane's own process, so the pane goes with it. */
  ownsPane: boolean;
}

/** The process to stop when the user closes or restarts the agent: the agent itself where one runs, else the pane's job. */
export async function jobOf(rootPid: number): Promise<Job> {
  const m = await maps();
  const pid = pickProcess(m.procs, rootPid);
  return { pid, ownsPane: pid === rootPid };
}

/** SIGKILL a known set of processes and wait for the one that matters to be reaped. */
export async function killAll(pids: number[], waitFor: number): Promise<void> {
  for (const pid of pids) if (pid > 1 && pid !== process.pid && alive(pid)) signal(pid, "SIGKILL");
  for (let waited = 0; waited < 1000 && alive(waitFor); waited += 50) await Bun.sleep(50);
}

export const childrenOf = (pid: number): Promise<number[]> => subtree(pid);