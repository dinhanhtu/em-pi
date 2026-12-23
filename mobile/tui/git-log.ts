// A pane's commit history in the text client: the list the phone's History view shows, one commit opened for its message and the
// files it changed, and one of those files as the diff that commit made. Read-only: git itself is left to the terminal.

import type { GitCommit, GitCommitDetail } from "../web/src/types.ts";
import { commitAge, logQuery, NO_FILTER, statusWord } from "../web/src/git.ts";
import { clip, wrap } from "./term.ts";
import { selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const LOG_PAGE = 30;

export interface GitLogState {
  commits: GitCommit[];
  more: boolean;
  sel: number;
}

const base = (id: string) => `/api/panes/${encodeURIComponent(id)}/git`;

/** The page of the log that starts after `skip` commits, newest first. */
export const logPath = (id: string, skip: number): string => `${base(id)}/log?${logQuery(NO_FILTER, skip, LOG_PAGE)}`;

/** One commit's message and files; with `path`, that file's diff in the commit. */
export const commitPath = (id: string, hash: string, path?: string): string =>
  `${base(id)}/commit?hash=${encodeURIComponent(hash)}${path ? `&path=${encodeURIComponent(path)}` : ""}`;

/** ↑↓ choose a commit; "open" shows it, "older" asks for the next page, "reload" reads the newest page again. */
export function logKey(s: GitLogState, k: string, page: number): "back" | "open" | "older" | "reload" | null {
  const last = Math.max(0, s.commits.length - 1);
  const half = Math.max(1, Math.floor(page / 2));
  if (k === "q" || k === "esc" || k === "backspace") return "back";
  if (k === "enter") return s.commits.length ? "open" : null;
  if (k === "o") return s.more ? "older" : null;
  if (k === "r") return "reload";
  const to = k === "up" || k === "k" ? s.sel - 1 : k === "down" || k === "j" ? s.sel + 1 : k === "pgup" ? s.sel - page : k === "pgdn" ? s.sel + page
    : k === "ctrl-u" ? s.sel - half : k === "ctrl-d" ? s.sel + half : k === "g" ? 0 : k === "G" ? last : s.sel;
  s.sel = Math.min(Math.max(0, to), last);
  return null;
}

/** Two rows a commit: its subject with the branches and tags on it, then the short hash, author and age. */
export function logLines(s: GitLogState, rows: number, w: number, now = Date.now()): string[] {
  if (!s.commits.length) return [t.muted("  No commits here yet.")];
  const room = Math.max(1, Math.floor(rows / 2));
  const first = windowStart(s.sel, s.commits.length, room * 2, 2);
  return s.commits.slice(first, first + room).flatMap((c, n) => {
    const on = first + n === s.sel;
    const refs = c.refs.length ? `  ${t.cyan(c.refs.join(" "))}` : "";
    return [
      selectRow(`${t.fg(c.subject)}${refs}`, on, w),
      selectRow(`  ${t.muted(`${c.short} · ${c.author} · ${commitAge(c.date, now)}`)}`, on, w),
    ];
  });
}

export const logHint = (s: GitLogState): string =>
  `↑↓ choose · Enter open${s.more ? " · o older" : ""} · g/G newest/oldest loaded · r read again · q back`;

export interface CommitView {
  commit: GitCommitDetail;
  sel: number;
  from: number;
  at?: number;
}

/** The commit's message, then one pick per changed file (its row); a renamed file shows where it came from. */
export function commitRows(c: GitCommitDetail, w: number, now = Date.now()): { lines: string[]; picks: number[] } {
  const body = c.body.trim();
  const lines = [
    t.bold(clip(c.subject, w)),
    t.muted(clip(`${c.short} · ${c.author} · ${commitAge(c.date, now)}${c.refs.length ? ` · ${c.refs.join(" ")}` : ""}`, w)),
    ...(body ? ["", ...wrap(body, w).map((l) => t.soft(l))] : []),
    "",
    t.accent(`${c.files.length} file${c.files.length === 1 ? "" : "s"} changed`),
  ];
  const picks: number[] = [];
  for (const f of c.files) {
    picks.push(lines.length);
    const letter = f.status.slice(0, 1);
    lines.push(clip(`  ${t.cyan(letter)} ${f.path}${f.from ? t.muted(` ← ${f.from}`) : ""} ${t.muted(statusWord(letter))}`, w));
  }
  return { lines, picks };
}
