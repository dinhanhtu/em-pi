// A routine started from the dashboard runs for minutes to hours (`em routine run` waits on its omp steps). Started plainly from the
// service it stays in the service's cgroup: every deploy's restart then SIGKILLs the agent mid-step, and the agent's memory (builds,
// test runs) is counted as the dashboard's. A transient scope of its own keeps it alive across restarts and accounted for separately.

import { readFileSync } from "node:fs";

/** True when the innermost systemd unit of this process is a *service* (a tmux or terminal scope is not one: nothing there is killed with it). Every path runs through user@UID.service, so only the last unit counts. */
export function inService(cgroup: string = readCgroup()): boolean {
  const units = cgroup.match(/[^/\s]+\.(service|scope)(?=\/|\s|$)/g);
  return units?.at(-1)?.endsWith(".service") ?? false;
}

function readCgroup(): string {
  try {
    return readFileSync("/proc/self/cgroup", "utf8");
  } catch {
    return "";
  }
}

/** The command to spawn for `bin args`: wrapped in `systemd-run --user --scope` inside a service, unchanged anywhere else or without systemd-run. */
export function detachedCommand(bin: string, args: string[], cgroup?: string, which: (name: string) => string | null = Bun.which): [string, string[]] {
  const run = inService(cgroup) ? which("systemd-run") : null;
  return run ? [run, ["--user", "--scope", "--quiet", "--collect", "--", bin, ...args]] : [bin, args];
}
