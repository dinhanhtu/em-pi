// A new shell in rex, for the dashboard's open-project / open-agent / resume buttons while a rex server is running.
// Reads go only to a server that is already live (--autostart=false, as everywhere in rex.ts). Opening is different: after
// a reboot rex has no session (its user server exits when empty), and falling back to tmux then would leave every
// project opened before anyone touches rex in tmux for good, so an open starts rex with its first window.

import { existsSync, readFileSync } from "node:fs";
import { userInfo } from "node:os";
import { $ } from "bun";
import { detachedCommand } from "./detach.ts";
import { REX_PREFIX, realRun, rexInstalled, shortId, type Run } from "./rex.ts";

/** The shell /etc/passwd lists for `user`; bun's os.userInfo().shell says "unknown", so the file is read directly. */
export function passwdShell(passwd: string, user: string): string | null {
  const line = passwd.split("\n").find((l) => l.startsWith(`${user}:`));
  const shell = line?.split(":")[6];
  return shell?.startsWith("/") ? shell : null;
}

/** The person's login shell: a service has no $SHELL, and rex needs a command to run. */
const loginShell = (): string => {
  const env = process.env.SHELL;
  if (env && existsSync(env)) return env;
  try {
    return passwdShell(readFileSync("/etc/passwd", "utf8"), userInfo().username) ?? "/bin/sh";
  } catch {
    return "/bin/sh";
  }
};

/** The oldest live rex session's label, or null with no binary, no server or no session; never starts a server. */
async function liveSession(run: Run): Promise<string | null> {
  if (!rexInstalled()) return null;
  try {
    // A busy server times out the quick ask; a down one fails at once, so the patient retry costs nothing there. Without it a
    // busy server reads as "no session" and the open would start a second one.
    const out = (await run(["ls", "--json"])) ?? (await run(["ls", "--json"], "20s"));
    return (JSON.parse(out ?? "{}") as { sessions?: { label?: string }[] }).sessions?.[0]?.label ?? null;
  } catch {
    return null;
  }
}

/** Whether a rex server is already live (the binary present and at least one session), without starting one. */
export async function rexLive(run: Run = realRun): Promise<boolean> {
  return (await liveSession(run)) !== null;
}

/**
 * `rex new`, which starts the local server when none runs (no --autostart=false here). That server is a daemon of whatever
 * ran `rex new`; run from the dashboard's service it was killed with it, every deploy or OOM kill, and every rex pane
 * vanished ("This pane has closed"). A scope of its own keeps it up.
 */
const realStart: Run = async (args) => {
  const [bin, argv] = detachedCommand("rex", ["--timeout", "10s", ...args]);
  const res = await $`${bin} ${argv}`.nothrow().quiet();
  return res.exitCode === 0 ? res.stdout.toString("utf8") : null;
};

/**
 * A new rex window running the login shell in `dir`, labelled `name`, left unfocused so nobody's screen jumps (the
 * tmux window is opened the same way). Returns its pane id, or null when rex is not installed or could not open it.
 * --interactive makes the shell read its usual startup files, as a terminal the person opens themselves would.
 */
export function rexOpen(dir: string, name: string, run: Run = realRun, shell = loginShell(), start: Run = realStart): Promise<string | null> {
  // One at a time: two opens racing before any session exists would each start their own.
  const result = opening.then(() => openOne(dir, name, run, shell, start));
  opening = result.catch(() => null);
  return result;
}

let opening: Promise<unknown> = Promise.resolve();

async function openOne(dir: string, name: string, run: Run, shell: string, start: Run): Promise<string | null> {
  if (!rexInstalled()) return null;
  try {
    const session = await liveSession(run);
    if (!session) {
      const made = JSON.parse((await start(["new", "--json", "--interactive", "--window", name, "--cwd", dir, "--", shell])) ?? "{}") as {
        initial_windows?: { block_ids?: string[] }[];
      };
      const first = made.initial_windows?.[0]?.block_ids?.[0];
      return first ? REX_PREFIX + shortId(first) : null;
    }
    // Named because `rex run` refuses to guess once two sessions exist (the dashboard has no REX_SERVER/active session of its own).
    const block = (JSON.parse((await run(["run", "--session", session, "--interactive", "--cwd", dir, "--label", name, "--focus=false", "--json", "--", shell])) ?? "{}") as { block_ids?: string[] }).block_ids?.[0];
    return block ? REX_PREFIX + shortId(block) : null;
  } catch {
    return null;
  }
}
