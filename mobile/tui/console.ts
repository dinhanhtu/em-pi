// The global Console in the text client, as the phone's #/console: a project folder is picked from the projects list, commands run
// there one at a time with their output kept (GET/POST /api/projects/<name>/console). It is not a pty: no full-screen programs.

import { filterProjects } from "../web/src/logic.ts";
import type { Project } from "../web/src/types.ts";
import { clip, wrap } from "./term.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

/** The server refuses a longer command (console-routes.ts MAX_COMMAND_CHARS), so typing stops there instead of failing on Enter. */
export const COMMAND_MAX = 4000;
/** Output rows kept per run on screen: the server keeps the end of long output, and a long one would push every other run away. */
const RUN_ROWS = 40;

export interface ConsoleRun {
  id: string;
  command: string;
  ended: number | null;
  exit: number | null;
  output: string;
  label?: string;
}

export interface ConsoleState {
  projects: Project[];
  /** The folder commands run in, or null until one is picked. */
  project: string | null;
  cwd: string;
  /** Oldest first, so the newest is what the screen ends on. */
  runs: ConsoleRun[];
  /** The command being typed, or null while reading. */
  typed: string | null;
  /** Which earlier command ↑ shows (0 = newest), or -1 while the line is the user's own. */
  recall: number;
  pick: { query: string; sel: number } | null;
  /** A command waiting for a project to be picked: it goes into the input line once one is (a code block sent from a transcript). */
  draft?: string;
  from: number;
  at?: number;
}

export const startConsole = (projects: Project[], project: string | null, draft = ""): ConsoleState => ({
  projects,
  project,
  cwd: "",
  runs: [],
  typed: project ? draft : null,
  recall: -1,
  pick: project ? null : { query: "", sel: 0 },
  ...(!project && draft ? { draft } : {}),
  from: Number.MAX_SAFE_INTEGER,
});

export const consolePath = (project: string, rest = ""): string => `/api/projects/${encodeURIComponent(project)}/console${rest}`;

export const shownPicks = (s: ConsoleState): Project[] => filterProjects(s.projects, s.pick?.query ?? "");

/** The newest run that has not finished: what `s` stops. */
export const runningRun = (s: ConsoleState): ConsoleRun | undefined => [...s.runs].reverse().find((r) => r.ended === null);

export type ConsoleStep = "back" | "choose" | "run" | "stop" | "reload" | "projects" | "complete" | null;

/** The host's zsh history, as the phone's Console input ghosts it: the newest command that continues the line. */
export const historyPath = (line: string): string => `/api/console/history?prefix=${encodeURIComponent(line)}&limit=1`;

/** One key: the picker filters and chooses, the command line types, otherwise the keys read. Scrolling is left to the caller. */
export function consoleKey(s: ConsoleState, k: string): ConsoleStep {
  if (s.pick) {
    const p = s.pick;
    if (k === "esc") {
      if (p.query !== "") (p.query = ""), (p.sel = 0);
      else if (s.project === null) return "back";
      else s.pick = null;
      return null;
    }
    if (k === "enter") return shownPicks(s).length > 0 ? "choose" : null;
    if (k === "up") p.sel = Math.max(0, p.sel - 1);
    else if (k === "down") p.sel = Math.min(Math.max(0, shownPicks(s).length - 1), p.sel + 1);
    else if (k === "backspace") (p.query = [...p.query].slice(0, -1).join("")), (p.sel = 0);
    else if ([...k].length === 1 && k >= " ") (p.query += k), (p.sel = 0);
    return null;
  }
  if (s.typed !== null) {
    if (k === "esc") s.typed = null;
    else if (k === "enter") return s.typed.trim() ? "run" : null;
    else if (k === "tab") return "complete";
    else if (k === "up" || k === "down") {
      const past = [...s.runs].reverse();
      const at = Math.min(past.length - 1, Math.max(-1, s.recall + (k === "up" ? 1 : -1)));
      s.recall = at;
      s.typed = at < 0 ? "" : (past[at]?.command ?? s.typed);
    } else if (k === "backspace") (s.typed = [...s.typed].slice(0, -1).join("")), (s.recall = -1);
    else if ([...k].length === 1 && k >= " " && [...s.typed].length < COMMAND_MAX) (s.typed += k), (s.recall = -1);
    return null;
  }
  if (k === "q" || k === "esc" || k === "backspace") return "back";
  if (k === "i" || k === "enter") s.typed = "";
  else if (k === "p") return "projects";
  else if (k === "s") return "stop";
  else if (k === "r") return "reload";
  return null;
}

const ANSI = /\x1b\[[0-9;:?]*[A-Za-z]/g;
/** What a terminal would leave on screen: colour codes dropped, and a progress line rewritten with \r keeps its last version. */
const plainRows = (output: string): string[] => output.replace(ANSI, "").replace(/\n$/, "").split("\n").map((l) => l.split("\r").pop() ?? "");

export function consoleLines(s: ConsoleState, w: number): string[] {
  if (s.runs.length === 0) return [`  ${t.muted(`Run a command in ${s.cwd || s.project}. Its output stays here.`)}`];
  const out: string[] = [];
  for (const r of s.runs) {
    const state = r.ended === null ? t.yellow("running") : r.exit === 0 ? t.green("ok") : t.red(`exit ${r.exit ?? "?"}`);
    out.push(`${t.cyan("$")} ${t.bold(clip(r.command.split("\n")[0]!, Math.max(8, w - 20)))} ${state}${r.label ? t.muted(` · ${r.label}`) : ""}`);
    const rows = plainRows(r.output).flatMap((l) => (l ? wrap(l, Math.max(8, w - 2)) : [""]));
    const hidden = Math.max(0, rows.length - RUN_ROWS);
    if (hidden) out.push(`  ${t.muted(`… ${hidden} earlier line${hidden === 1 ? "" : "s"}`)}`);
    for (const l of rows.slice(hidden)) out.push(`  ${t.soft(l)}`);
    out.push("");
  }
  return out;
}

export function pickLines(s: ConsoleState, rows: number, w: number): string[] {
  const list = shownPicks(s);
  const p = s.pick!;
  const out = [t.accent("Pick the project to run commands in"), paintRow(`${t.cyan("/")}${t.fg(p.query)}${t.cyan("▌")}`, w, PALETTE.darkTitanium)];
  if (!list.length) return [...out, t.muted(p.query.trim() ? "  No project matches." : "  No project folders found.")];
  for (let i = windowStart(p.sel, list.length, Math.max(1, rows - out.length), 1); i < list.length && out.length < rows; i++) {
    out.push(selectRow(`${t.fg(list[i]!.name)}${list[i]!.git ? `  ${t.pink("git")}` : ""}`, i === p.sel, w));
  }
  return out;
}

export const consoleHint = (s: ConsoleState): string =>
  s.pick
    ? "type to filter · ↑↓ choose · Enter pick · Esc back"
    : s.typed !== null
      ? "Enter run · ↑↓ earlier commands · Tab finish from shell history · Esc read"
      : `↑↓ PgUp/PgDn scroll · g/G top/bottom · i type${runningRun(s) ? " · s stop" : ""} · p project · r reload · q back`;
