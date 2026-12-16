// A new shell in rex, for the dashboard's open-project / open-agent / resume buttons while a rex server is running.
// Only a server that is already live is used (--autostart=false, as everywhere in rex.ts): with none, the caller opens
// a tmux window as before.

import { existsSync, readFileSync } from "node:fs";
import { userInfo } from "node:os";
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

/** Whether a rex server is already live (the binary present and at least one session), without starting one. */
export async function rexLive(run: Run = realRun): Promise<boolean> {
  if (!rexInstalled()) return false;
  try {
    return !!(JSON.parse((await run(["ls", "--json"])) ?? "{}") as { sessions?: unknown[] }).sessions?.length;
  } catch {
    return false;
  }
}

/**
 * A new rex window running the login shell in `dir`, labelled `name`, left unfocused so nobody's screen jumps (the
 * tmux window is opened the same way). Returns its pane id, or null when rex is not running or could not open it.
 * --interactive makes the shell read its usual startup files, as a terminal the person opens themselves would.
 */
export async function rexOpen(dir: string, name: string, run: Run = realRun, shell = loginShell()): Promise<string | null> {
  if (!(await rexLive(run))) return null;
  const out = await run(["run", "--interactive", "--cwd", dir, "--label", name, "--focus=false", "--json", "--", shell]);
  try {
    const block = (JSON.parse(out ?? "{}") as { block_ids?: string[] }).block_ids?.[0];
    return block ? REX_PREFIX + shortId(block) : null;
  } catch {
    return null;
  }
}
