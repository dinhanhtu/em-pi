import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

// Commands run from the phone's Console view: a shell command in a project folder, its output captured (no terminal screen),
// kept in memory for this server's life. One shared list per folder, so two panes in a project see the same runs.

const MAX_OUTPUT = 200_000;
const KEEP_RUNS = 30;
const MAX_RUNNING = 3;
const TIMEOUT_MS = 10 * 60_000;
/** The list carries only the end of each run's output: a long one is fetched whole on request. */
export const TAIL_CHARS = 8000;
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\r(?!\n)/g;

// A project with an .envrc gets its environment (nix shell, OPENSSL_DIR, ...) from direnv, which a terminal loads
// through its prompt hook and a plain `bash -c` never does. Load it the way the hook would; a blocked or failing
// .envrc exports nothing, so the command still runs with the plain environment.
const direnvBin = (): string | undefined => ["/run/current-system/sw/bin", "/bin", "/usr/bin"].map((d) => `${d}/direnv`).find(existsSync);
const hasEnvrc = (cwd: string): boolean => {
  for (let dir = cwd; ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".envrc"))) return true;
    if (dirname(dir) === dir) return false;
  }
};
export const withDirenv = (cwd: string, command: string): string =>
  direnvBin() && hasEnvrc(cwd) ? `eval "$(direnv export bash 2>/dev/null)"\n${command}` : command;

export interface Run {
  id: string;
  cwd: string;
  command: string;
  started: number;
  ended: number | null;
  exit: number | null;
  output: string;
  /** Characters cut from the front once the output passed its cap. */
  cut: number;
  stop: () => void;
}

const runs: Run[] = [];

export const listRuns = (cwd: string): Run[] => runs.filter((r) => r.cwd === cwd).slice(-8).reverse();
export const findRun = (cwd: string, id: string): Run | undefined => runs.find((r) => r.cwd === cwd && r.id === id);

/** Forgets a finished run; one still going is left (Stop it first). */
export function removeRun(cwd: string, id: string): boolean {
  const i = runs.findIndex((r) => r.cwd === cwd && r.id === id && r.ended !== null);
  if (i >= 0) runs.splice(i, 1);
  return i >= 0;
}

export function clearRuns(cwd: string): void {
  for (let i = runs.length - 1; i >= 0; i--) if (runs[i]!.cwd === cwd && runs[i]!.ended !== null) runs.splice(i, 1);
}

export function summary(r: Run, full = false) {
  const text = full || r.output.length <= TAIL_CHARS ? r.output : r.output.slice(-TAIL_CHARS);
  return { id: r.id, command: r.command, started: r.started, ended: r.ended, exit: r.exit, output: text, shortened: r.cut > 0 || text.length < r.output.length };
}

const append = (r: Run, chunk: string) => {
  r.output += chunk.replace(ANSI, "");
  if (r.output.length > MAX_OUTPUT) {
    r.cut += r.output.length - MAX_OUTPUT;
    r.output = r.output.slice(-MAX_OUTPUT);
  }
};

async function pump(r: Run, stream: ReadableStream<Uint8Array>): Promise<void> {
  const decoder = new TextDecoder();
  for await (const part of stream) append(r, decoder.decode(part, { stream: true }));
}

/** Starts the command in its own session so Stop and the time limit reach what it started, not only the shell. */
export function startRun(cwd: string, command: string): Run | string {
  if (runs.filter((r) => r.ended === null).length >= MAX_RUNNING) return `Only ${MAX_RUNNING} commands can run at once: stop one first.`;
  const proc = Bun.spawn(["setsid", "bash", "-c", withDirenv(cwd, command)], {
    cwd,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, TERM: "dumb", NO_COLOR: "1", PAGER: "cat", GIT_PAGER: "cat", GIT_TERMINAL_PROMPT: "0" },
  });
  const signal = (sig: NodeJS.Signals) => {
    try {
      process.kill(-proc.pid, sig);
    } catch {
      proc.kill(sig);
    }
  };
  const r: Run = { id: crypto.randomUUID().slice(0, 8), cwd, command, started: Date.now(), ended: null, exit: null, output: "", cut: 0, stop: () => signal("SIGTERM") };
  runs.push(r);
  while (runs.length > KEEP_RUNS) {
    const old = runs.findIndex((x) => x.ended !== null);
    if (old < 0) break;
    runs.splice(old, 1);
  }
  const timer = setTimeout(() => {
    append(r, "\n[stopped: ran longer than 10 minutes]\n");
    signal("SIGTERM");
    setTimeout(() => signal("SIGKILL"), 3000);
  }, TIMEOUT_MS);
  void Promise.all([pump(r, proc.stdout), pump(r, proc.stderr), proc.exited]).then(([, , code]) => {
    clearTimeout(timer);
    r.exit = code;
    r.ended = Date.now();
  });
  return r;
}
