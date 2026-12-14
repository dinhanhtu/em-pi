// Live terminals for panes. ttyd serves one pane's tmux session to a browser; it is started
// on demand, bound to loopback, reached only through the dashboard's authenticated proxy
// (terminal-routes.ts) and stopped when nobody has used it for a while.

import type { PaneInfo } from "./panes.ts";

export interface Launched {
  kill(): void;
  exited: Promise<unknown>;
}
export type Launcher = (args: string[]) => Launched;

export interface Term {
  n: string; // pane number: %7 is /term/7/
  paneId: string;
  port: number;
  proc: Launched;
  lastSeen: number;
  sockets: number; // open websockets through the proxy
}

export const termPath = (paneId: string): string => `/term/${paneId.slice(1)}`;

/** tmux arguments that join the pane's session as a second client and land on that pane.
 *  A grouped session has its own current window, so the desktop client is not moved; it is dropped on detach. */
export const attachArgs = (session: string, paneId: string): string[] => [
  "tmux", "new-session", "-t", session,
  ";", "set-option", "destroy-unattached", "on",
  ";", "select-window", "-t", paneId,
  ";", "select-pane", "-t", paneId,
];

export const ttydArgs = (port: number, paneId: string, session: string, bin = "ttyd"): string[] => [
  bin, "-W", "-i", "127.0.0.1", "-p", String(port), "-b", termPath(paneId),
  "-t", "fontSize=15", "-t", "disableLeaveAlert=true",
  ...attachArgs(session, paneId),
];

const SAFE = /^[\w%@.:=+\/-]+$/;
const sq = (s: string): string => (SAFE.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

export interface SshInfo {
  host: string;
  user: string;
  port: number;
  command: string; // paste into any terminal
  uri: string; // opens an SSH app (Termius, Blink, ...) at the host
}

/** The ssh command that attaches to a pane the same way the web terminal does. */
export function sshInfo(pane: Pick<PaneInfo, "paneId" | "session">, who: { host: string; user: string; port: number; tmuxTmpdir?: string }): SshInfo {
  const remote = attachArgs(pane.session, pane.paneId).map((a) => (a === ";" ? "\\;" : sq(a))).join(" ");
  const env = who.tmuxTmpdir ? `env TMUX_TMPDIR=${sq(who.tmuxTmpdir)} ` : "";
  const port = who.port === 22 ? "" : ` -p ${who.port}`;
  return {
    host: who.host,
    user: who.user,
    port: who.port,
    command: `ssh -t${port} ${who.user}@${who.host} ${sq(env + remote)}`,
    uri: `ssh://${who.user}@${who.host}${who.port === 22 ? "" : `:${who.port}`}`,
  };
}

export interface TerminalsOptions {
  launch: Launcher;
  ready: (port: number, path: string) => Promise<void>; // resolves once ttyd answers
  freePort: () => Promise<number>;
  now?: () => number;
  idleMs?: number;
  max?: number;
  ttyd?: string;
}

export class Terminals {
  private readonly terms = new Map<string, Term>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly now: () => number;
  private readonly idleMs: number;
  private readonly max: number;

  constructor(private readonly opt: TerminalsOptions) {
    this.now = opt.now ?? Date.now;
    this.idleMs = opt.idleMs ?? 10 * 60_000;
    this.max = opt.max ?? 4;
  }

  get(n: string): Term | undefined {
    return this.terms.get(n);
  }

  /** The pane's terminal, started if it is not running. */
  async open(pane: Pick<PaneInfo, "paneId" | "session">): Promise<Term> {
    const n = pane.paneId.slice(1);
    const running = this.terms.get(n);
    if (running) {
      running.lastSeen = this.now();
      return running;
    }
    if (this.terms.size >= this.max) throw new Error(`At most ${this.max} terminals can be open; close one first.`);
    const port = await this.opt.freePort();
    const proc = this.opt.launch(ttydArgs(port, pane.paneId, pane.session, this.opt.ttyd));
    const term: Term = { n, paneId: pane.paneId, port, proc, lastSeen: this.now(), sockets: 0 };
    this.terms.set(n, term);
    void proc.exited.then(() => {
      if (this.terms.get(n) === term) this.terms.delete(n);
    });
    try {
      await this.opt.ready(port, termPath(pane.paneId));
    } catch (err) {
      this.close(n);
      throw err;
    }
    this.timer ??= setInterval(() => this.reap(), 30_000);
    this.timer.unref?.();
    return term;
  }

  close(n: string): void {
    const t = this.terms.get(n);
    if (!t) return;
    this.terms.delete(n);
    t.proc.kill();
  }

  /** Stops terminals with no open socket that nobody has touched for `idleMs`. */
  reap(): void {
    for (const t of [...this.terms.values()]) if (t.sockets === 0 && this.now() - t.lastSeen > this.idleMs) this.close(t.n);
  }

  closeAll(): void {
    for (const n of [...this.terms.keys()]) this.close(n);
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
