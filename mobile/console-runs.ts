import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseAnsi } from "./web/src/ansi.ts";

// Commands run from the phone's Console view: a shell command in a project folder, its output captured (no terminal screen),
// kept in memory for this server's life. One shared list per folder, so two panes in a project see the same runs.

const MAX_OUTPUT = 200_000;
const KEEP_RUNS = 30;
export const MAX_PINNED = 5;
export const MAX_LABEL = 80;
const MAX_RUNNING = 3;
const TIMEOUT_MS = 10 * 60_000;
/** A command that ran at least this long is worth a notification: a quick one is over before you look away. */
export const NOTIFY_AFTER_MS = 10_000;
/** The list carries only the end of each run's output: a long one is fetched whole on request. */
export const TAIL_CHARS = 8000;
/** Full escape strip, for the plain text a notification or the finish note carries. */
const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07|\r(?!\n)/g;

// A service starts with a minimal PATH, so a tool the person has in their terminal (fly, the ai-w shims, ~/.local/bin,
// ~/bin) is "not found" in the Console. Those dirs are added by the shell's *interactive* rc, which a plain shell run
// for one command never sources. Read that PATH from the person's own shell once and hand it to every run.
const POSIX_SHELL = /^(?:zsh|bash|sh|dash|ksh)$/;
const firstShell = (names: string[]) => names.map((n) => ["/run/current-system/sw/bin", "/bin", "/usr/bin"].map((d) => `${d}/${n}`)).flat().find(existsSync);
// The shell to read the terminal PATH from: the login shell when it is POSIX-like, else zsh, else bash (never fish —
// its syntax differs from the commands typed here). Used only for the one-time probe below.
const interactiveShell = (): string => {
  const env = process.env.SHELL ?? "";
  if (POSIX_SHELL.test(env.split("/").pop() ?? "")) return env;
  return firstShell(["zsh", "bash"]) ?? env ?? "/bin/sh";
};
// The shell that runs the command. bash keeps the PATH we hand it; zsh rewrites PATH at startup on this system, which
// would drop the interactive additions again. bash is also what the Console used before, so commands keep working.
const execShell = (): string => firstShell(["bash", "sh"]) ?? "/bin/sh";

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

let probedPath: string | null = null;
const terminalPath = (): string => {
  if (probedPath === null) {
    let p = "";
    try {
      const out = Bun.spawnSync([interactiveShell(), "-ilc", 'printf %s "$PATH"'], { stdin: "ignore", timeout: 5000 });
      p = (out.stdout?.toString() ?? "").trim().split("\n").pop() ?? "";
    } catch {
      p = "";
    }
    probedPath = p.includes("/") ? p : "";
  }
  return probedPath || process.env.PATH || "";
};

export interface Run {
  id: string;
  cwd: string;
  /** The pane that ran it, so a finished command's notification opens back to its Console. */
  paneId: string;
  command: string;
  started: number;
  ended: number | null;
  exit: number | null;
  output: string;
  /** Characters cut from the front once the output passed its cap. */
  cut: number;
  /** The last chunk ended on a carriage return, whose meaning (a line break or an overwrite) the next chunk decides. */
  pendingCr: boolean;
  /** A name the person gave the run, shown beside its command; empty when it has none. */
  label: string;
  /** A long run that has finished and not been opened since: it badges the Console chip until seen. */
  unseen: boolean;
  /** Kept through Clear log and the cap on kept runs, until unpinned or removed by hand. */
  pinned: boolean;
  stop: () => void;
  /** Ctrl-C: SIGINT to the whole command, which a program may catch and clean up after, unlike stop. */
  interrupt: () => void;
  /** Types text to the command (no newline is added); null ends its input, as Ctrl-D does. */
  input: (text: string | null) => void;
}

const runs: Run[] = [];

/** The folder's last 8 runs, newest first, and any pinned older ones in their place. */
export function listRuns(cwd: string): Run[] {
  const mine = runs.filter((r) => r.cwd === cwd);
  const recent = new Set(mine.slice(-8));
  return mine.filter((r) => r.pinned || recent.has(r)).reverse();
}

/** Names a run (an empty label takes the name away); false when it is not kept. */
export function labelRun(cwd: string, id: string, label: string): boolean {
  const r = findRun(cwd, id);
  if (r) r.label = label;
  return r !== undefined;
}

/** Pins or unpins a run; false when it is not kept, or the folder already has MAX_PINNED pinned. */
export function pinRun(cwd: string, id: string, pinned: boolean): "ok" | "gone" | "full" {
  const r = findRun(cwd, id);
  if (!r) return "gone";
  if (pinned && !r.pinned && runs.filter((x) => x.cwd === cwd && x.pinned).length >= MAX_PINNED) return "full";
  r.pinned = pinned;
  return "ok";
}

let finishHook: ((r: Run) => void) | null = null;
/** Wire the server's notifier: called once when a long command finishes. */
export const onRunFinish = (cb: ((r: Run) => void) | null): void => {
  finishHook = cb;
};

/** Finished long runs not opened yet, newest first. */
export const pendingRuns = (cwd: string): Run[] => runs.filter((r) => r.cwd === cwd && r.unseen).reverse();

/** Clears the unseen mark: opening the Console means its results are read. */
export function markSeen(cwd: string): void {
  for (const r of runs) if (r.cwd === cwd) r.unseen = false;
}

/** The one-line note for a finished run: the exit code when it failed, then the last line it printed. */
export function finishNote(r: Run, max = 140): string {
  const lines = r.output.replace(ANSI, "").split("\n").map((s) => s.trim()).filter(Boolean);
  const text = `${r.exit ? `exit ${r.exit}: ` : ""}${lines[lines.length - 1] ?? "(no output)"}`;
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export const findRun = (cwd: string, id: string): Run | undefined => runs.find((r) => r.cwd === cwd && r.id === id);

/** Forgets a finished run; one still going is left (Stop it first). */
export function removeRun(cwd: string, id: string): boolean {
  const i = runs.findIndex((r) => r.cwd === cwd && r.id === id && r.ended !== null);
  if (i >= 0) runs.splice(i, 1);
  return i >= 0;
}

export function clearRuns(cwd: string): void {
  for (let i = runs.length - 1; i >= 0; i--) if (runs[i]!.cwd === cwd && runs[i]!.ended !== null && !runs[i]!.pinned) runs.splice(i, 1);
}

/** A name for the saved output, from the command: `npm test -- --run` -> `npm-test-run.txt`. */
export function outputFileName(command: string): string {
  const slug = command.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return `${slug || "output"}.txt`;
}

/** What a terminal would show of the run's output, without the colour codes. */
export const plainOutput = (r: Run): string => parseAnsi(r.output).map((sp) => sp.text).join("");

export function summary(r: Run, full = false) {
  const text = full || r.output.length <= TAIL_CHARS ? r.output : r.output.slice(-TAIL_CHARS);
  return { id: r.id, command: r.command, started: r.started, ended: r.ended, exit: r.exit, output: text, label: r.label, pinned: r.pinned, shortened: r.cut > 0 || text.length < r.output.length };
}

/** A bare carriage return sends the cursor back to the line's start, so what follows replaces the line (a progress bar
 *  stays one line, as on a terminal). Colour codes are kept for the view. */
const append = (r: Run, chunk: string) => {
  let text = (r.pendingCr ? "\r" : "") + chunk;
  r.pendingCr = text.endsWith("\r");
  if (r.pendingCr) text = text.slice(0, -1);
  const [first, ...rest] = text.replace(/\r\n/g, "\n").split("\r");
  r.output += first;
  for (const part of rest) r.output = r.output.slice(0, r.output.lastIndexOf("\n") + 1) + part;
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
export function startRun(cwd: string, command: string, paneId = "", notifyAfterMs = NOTIFY_AFTER_MS): Run | string {
  if (runs.filter((r) => r.ended === null).length >= MAX_RUNNING) return `Only ${MAX_RUNNING} commands can run at once: stop one first.`;
  const proc = Bun.spawn(["setsid", execShell(), "-c", withDirenv(cwd, command)], {
    cwd,
    stdin: "pipe", // a command that asks (y/n) can be answered; Ctrl-D ends the input of one that reads until end of file
    stdout: "pipe",
    stderr: "pipe",
    // PATH comes from the person's interactive shell, so the Console finds the same commands as kitty/ghostty. Colour
    // is kept (no NO_COLOR, a real TERM, and the force flags tools honour when their output is a pipe) so cargo/ls
    // read like a terminal.
    env: { ...process.env, PATH: terminalPath(), TERM: "xterm-256color", CARGO_TERM_COLOR: "always", FORCE_COLOR: "1", CLICOLOR_FORCE: "1", PAGER: "cat", GIT_PAGER: "cat", GIT_TERMINAL_PROMPT: "0" },
  });
  const signal = (sig: NodeJS.Signals) => {
    try {
      process.kill(-proc.pid, sig);
    } catch {
      proc.kill(sig);
    }
  };
  // A pipe, not a terminal: typed text is not echoed back, so it is added to the log where a terminal would show it.
  const feed = (text: string | null) => {
    if (r.ended !== null) return;
    try {
      if (text === null) void proc.stdin.end();
      else {
        void proc.stdin.write(text);
        void proc.stdin.flush();
        append(r, text);
      }
    } catch {
      // The command closed its input or exited between the check and the write: nothing is left to answer.
    }
  };
  const r: Run = { id: crypto.randomUUID().slice(0, 8), cwd, paneId, command, started: Date.now(), ended: null, exit: null, output: "", cut: 0, pendingCr: false, unseen: false, label: "", pinned: false, stop: () => signal("SIGTERM"), interrupt: () => signal("SIGINT"), input: (text) => feed(text) };
  runs.push(r);
  while (runs.length > KEEP_RUNS) {
    const old = runs.findIndex((x) => x.ended !== null && !x.pinned);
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
    // A command that outlasted the threshold is one the phone has likely left: badge the chip and announce it.
    if (r.ended - r.started >= notifyAfterMs) {
      r.unseen = true;
      finishHook?.(r);
    }
  });
  return r;
}
