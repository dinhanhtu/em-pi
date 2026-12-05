// A tmux server for the phone to start agents in, when none is running (after a reboot, before any terminal opened one).
// A server started by the dashboard itself would live in the dashboard's systemd cgroup, so the next restart of the
// dashboard (every deploy) would stop it and every agent in it. systemd-run puts it in a unit of its own, headless: no
// client needs to be attached, and `tmux -D` keeps it up with no sessions. A terminal that runs `tmux` later attaches to it.

import { $ } from "bun";

export const UNIT = "em-pi-tmux";
const READY_MS = 5000;

export interface ServerDeps {
  running(): Promise<boolean>;
  start(): Promise<{ ok: boolean; err: string }>;
  sleep(ms: number): Promise<void>;
}

/** The systemd-run command line that starts the headless server in its own transient unit. */
export function startCommand(tmux: string, tmpdir: string | undefined, unit = UNIT): string[] {
  return [
    "systemd-run", "--user", "--collect", "--quiet", `--unit=${unit}`,
    "--description=em-pi headless tmux server: agents started from the phone",
    ...(tmpdir ? ["-E", `TMUX_TMPDIR=${tmpdir}`] : []), // the socket directory the dashboard looks in
    tmux, "-D",
  ];
}

export const realDeps = (env: Record<string, string | undefined> = process.env): ServerDeps => ({
  // Any server answers a format query, with or without sessions.
  running: async () => (await $`tmux display-message -p ${"#{pid}"}`.nothrow().quiet()).exitCode === 0,
  start: async () => {
    const tmux = Bun.which("tmux");
    if (!tmux) return { ok: false, err: "tmux is not installed." };
    const r = await $`${startCommand(tmux, env.TMUX_TMPDIR, env.EM_PI_TMUX_UNIT || UNIT)}`.nothrow().quiet();
    return { ok: r.exitCode === 0, err: r.stderr.toString("utf8").trim() };
  },
  sleep: (ms) => Bun.sleep(ms),
});

export type Ensured = { ok: true; started: boolean } | { ok: false; error: string };

/** Makes sure a tmux server is running, starting a headless one when there is none. */
export async function ensureServer(deps: ServerDeps = realDeps(), readyMs = READY_MS): Promise<Ensured> {
  if (await deps.running()) return { ok: true, started: false };
  const s = await deps.start();
  if (!s.ok) return { ok: false, error: `Could not start tmux: ${s.err || "systemd-run failed"}` };
  for (let waited = 0; waited < readyMs; waited += 100) {
    if (await deps.running()) return { ok: true, started: true };
    await deps.sleep(100);
  }
  return (await deps.running()) ? { ok: true, started: true } : { ok: false, error: "tmux did not come up." };
}
