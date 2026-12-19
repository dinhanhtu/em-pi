// Live terminals for panes. ttyd serves one pane's tmux session to a browser; it is started
// on demand, listens on a unix socket in a private directory (no TCP port any local process could
// open), is reached only through the dashboard's authenticated proxy (terminal-routes.ts) and is
// stopped when nobody has used it for a while.

import type { PaneInfo } from "./panes.ts";

export interface Launched {
  kill(): void;
  exited: Promise<unknown>;
}
export type Launcher = (args: string[]) => Launched;

export interface Term {
  n: string; // pane number: %7 is /term/7/
  paneId: string;
  sock: string; // path of the unix socket ttyd listens on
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

// No -O (check-origin): ttyd would compare the Origin of the proxy's own upstream connection, which has none.
// The browser's Origin is checked on the dashboard's side, before the upgrade (terminal-origin.ts).
export const ttydArgs = (sock: string, paneId: string, session: string, bin = "ttyd"): string[] => [
  bin, "-W", "-i", sock, "-b", termPath(paneId),
  "-t", "fontSize=15", "-t", "disableLeaveAlert=true",
  ...attachArgs(session, paneId),
];

export interface TerminalsOptions {
  launch: Launcher;
  ready: (sock: string, path: string) => Promise<void>; // resolves once ttyd answers
  socketPath: (n: string) => string; // where pane n's ttyd listens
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
    const sock = this.opt.socketPath(n);
    const proc = this.opt.launch(ttydArgs(sock, pane.paneId, pane.session, this.opt.ttyd));
    const term: Term = { n, paneId: pane.paneId, sock, proc, lastSeen: this.now(), sockets: 0 };
    this.terms.set(n, term);
    void proc.exited.then(() => {
      if (this.terms.get(n) === term) this.terms.delete(n);
    });
    try {
      await this.opt.ready(sock, termPath(pane.paneId));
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
