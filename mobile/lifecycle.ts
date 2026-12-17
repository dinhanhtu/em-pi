// Close or restart the agent running in a pane. The agent is found from the pane itself (the foreground job on
// its tty, or the omp inside an nvim terminal), never from client input, and its whole process group is stopped
// so the subprocesses it spawned go with it: SIGTERM first, SIGKILL if it has not exited after a few seconds.

import { $ } from "bun";
import { readFileSync, readlinkSync } from "node:fs";
import { basename } from "node:path";
import { launchHost } from "./agents.ts";
import { LAUNCH_AGENTS, isLaunchAgent } from "./launch.ts";
import { openToggleterm, sendToChannel } from "./nvim.ts";
import { relaunchArgs, type Relaunch } from "./relaunch.ts";
import { ProcessTree, listProcesses } from "./proctree.ts";
import { isRex, rexStop } from "./rex.ts";
import { resolve, type Failure, type Resolved } from "./screen.ts";
import { backend, jobOf, listPanes, removePane, respawnPane, sendLiteralLine, stopJob } from "./panes.ts";

interface AgentProc {
  paneId: string;
  pid: number; // the process to read the command line from
  pgid: number;
  ownsPane: boolean; // the agent is the pane's own process, so the pane goes when it exits
}

async function foreground(r: Resolved): Promise<AgentProc | null> {
  if (r.target?.kind === "nested") {
    const tree = new ProcessTree(await listProcesses());
    const pid = tree.findOmpDescendant(r.target.jobPid);
    if (pid == null) return null;
    const pgid = Number((await $`ps -o pgid= -p ${pid}`.nothrow().quiet().text()).trim());
    return { paneId: r.paneId, pid, pgid: pgid || pid, ownsPane: false };
  }
  if (backend() === "pty") {
    const job = await jobOf(r.paneId);
    return job ? { paneId: r.paneId, pid: job.pid, pgid: job.pid, ownsPane: job.ownsPane } : null;
  }
  const tty = (await $`tmux display-message -p -t ${r.paneId} ${"#{pane_tty}"}`.nothrow().quiet().text()).trim().replace(/^\/dev\//, "");
  if (!tty) return null;
  const rows = (await $`ps -t ${tty} -o pid=,pgid=,tpgid=`.nothrow().quiet().text())
    .split("\n")
    .map((l) => l.trim().split(/\s+/).map(Number))
    .filter((c) => c.length === 3 && c.every(Number.isFinite));
  const leader = rows.find(([pid, pgid, tpgid]) => pid === pgid && pgid === tpgid);
  return leader ? { paneId: r.paneId, pid: leader[0]!, pgid: leader[1]!, ownsPane: leader[0] === r.pane.pid } : null;
}

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

async function waitFor(done: () => boolean | Promise<boolean>, ms: number): Promise<boolean> {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await Bun.sleep(100)) if (await done()) return true;
  return done();
}

/** Stops the agent's job; true once it is gone. */
async function stop(p: AgentProc): Promise<boolean> {
  if (p.pid <= 1 || p.pid === process.pid) return false;
  // A pty pane has no process group of its own: the job and the tree under it are stopped instead.
  if (backend() === "pty") return stopJob(p.pid);
  const send = (sig: NodeJS.Signals) => {
    try {
      process.kill(p.pgid === p.pid ? -p.pgid : p.pid, sig); // a job is its own group; otherwise only the agent itself
    } catch {}
  };
  send("SIGTERM");
  if (await waitFor(() => !alive(p.pid), 3000)) return true;
  send("SIGKILL");
  return waitFor(() => !alive(p.pid), 1000);
}

export const quote = (s: string): string => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`);
const plain = (s: string): boolean => !/[\x00-\x1f\x7f]/.test(s);

/** The command line to start in place of the agent, run from the directory it is in. */
function relaunchCommand(pid: number, agent: string, mode: Relaunch): string {
  let args: string[] = [];
  try {
    args = readFileSync(`/proc/${pid}/cmdline`, "utf8").split("\0").filter(Boolean);
  } catch {}
  const at = args.findIndex((a) => basename(a) === agent);
  let command = mode !== "restart" ? [agent, ...relaunchArgs([], mode)].join(" ") : isLaunchAgent(agent) ? LAUNCH_AGENTS[agent] : agent;
  if (at >= 0 && args.every(plain)) command = [agent, ...relaunchArgs(args.slice(at + 1), mode)].map(quote).join(" ");
  try {
    return `cd ${quote(readlinkSync(`/proc/${pid}/cwd`))} && ${command}`;
  } catch {
    return command;
  }
}

async function locate(paneId: string): Promise<{ r: Resolved; p: AgentProc; agent: string } | Failure> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (!r.agent) return { ok: false, error: "This pane is not running an agent.", status: 403 };
  const p = await foreground(r);
  if (!p) return { ok: false, error: "Could not find the agent's process.", status: 502 };
  return { r, p, agent: r.agent };
}

export async function closeAgent(paneId: string): Promise<{ ok: true; paneClosed: boolean } | Failure> {
  if (isRex(paneId)) {
    // Rex has no tty to read a job from: closing its block ends the agent, and the block with it.
    const r = await resolve(paneId);
    if ("ok" in r) return r;
    if (!r.agent) return { ok: false, error: "This pane is not running an agent.", status: 403 };
    return (await rexStop(paneId)) ? { ok: true, paneClosed: true } : { ok: false, error: "Rex did not close the block.", status: 502 };
  }
  const f = await locate(paneId);
  if ("ok" in f) return f;
  return (await stop(f.p)) ? { ok: true, paneClosed: f.p.ownsPane } : { ok: false, error: "The agent did not exit.", status: 500 };
}

/** Closes the pane whatever runs in it: the phone's Remove, for a shell that has no agent for Close to end. */
export async function removeAnyPane(paneId: string): Promise<{ ok: true } | Failure> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  return (await removePane(paneId)) ? { ok: true } : { ok: false, error: "The pane did not close.", status: 502 };
}

export async function restartAgent(paneId: string, mode: Relaunch = "restart"): Promise<{ ok: true; where: "terminal" | "toggleterm" } | Failure> {
  const f = await locate(paneId);
  if ("ok" in f) return f;
  if (f.p.ownsPane && backend() !== "pty") return { ok: false, error: "The agent is this pane's own process: closing it would close the pane.", status: 409 };
  const command = relaunchCommand(f.p.pid, f.agent, mode);
  if (!(await stop(f.p))) return { ok: false, error: "The agent did not exit.", status: 500 };
  // With no tmux the pane is a pty: one that was the agent itself comes back as the same shell, ready for the command.
  if (f.p.ownsPane && !(await respawnPane(paneId))) return { ok: false, error: "Closed, but the pane did not come back.", status: 500 };
  const t = f.r.target;
  if (t?.kind === "nested") {
    // The terminal's own job survives when omp ran under a shell: type into it. Otherwise it ended with omp: open a fresh float.
    if (alive(t.jobPid)) return (await sendToChannel(t.socket, t.channel, `\x15${command}\r`)) ? { ok: true, where: "terminal" } : { ok: false, error: "Delivery to nvim terminal failed.", status: 502 };
    const done = await openToggleterm(t.socket, command);
    return done === "ok" ? { ok: true, where: "toggleterm" } : { ok: false, error: "Closed, but could not reopen it in nvim.", status: 502 };
  }
  const atShell = await waitFor(async () => launchHost((await listPanes()).find((p) => p.paneId === paneId)?.command ?? "") === "shell", 3000);
  if (!atShell) return { ok: false, error: "Closed, but the pane is not at a shell prompt to restart in.", status: 409 };
  await sendLiteralLine(paneId, command);
  return { ok: true, where: "terminal" };
}
