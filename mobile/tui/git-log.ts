// A pane's commit history in the text client: the list the phone's History view shows, one commit opened for its message and the
// files it changed, and one of those files as the diff that commit made. Read-only: git itself is left to the terminal.

import type { GitCommit, GitCommitDetail } from "../web/src/types.ts";
import { activeFilters, commitAge, logQuery, type LogFilter, noMatch, NO_FILTER, statusWord } from "../web/src/git.ts";
import { cleanDay } from "../git-log-filter.ts";
import { clip, wrap } from "./term.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const LOG_PAGE = 30;

type TypingField = "query" | "path" | "since" | "until";

const FIELD_KEY: Record<string, TypingField> = { "/": "query", f: "path", d: "since", u: "until" };
const FIELD_LABEL: Record<TypingField, string> = { query: "/", path: "file ", since: "from ", until: "to " };

/** Why a typed box cannot be applied (the phone's date inputs cannot hold these), or null. Empty clears it. */
function refusal(filter: LogFilter, field: TypingField, text: string): string | null {
  if (field !== "since" && field !== "until") return null;
  const day = text.trim();
  if (!day) return null;
  if (!cleanDay(day)) return "a date like 2026-12-31";
  const [from, to] = field === "since" ? [day, filter.until] : [filter.since, day];
  return from && to && from > to ? "the first day is after the last day" : null;
}

export interface GitLogState {
  commits: GitCommit[];
  more: boolean;
  sel: number;
  /** What the server was asked to narrow the log to; paging and reading again keep it. */
  filter: LogFilter;
  /** The box that has the keys, with what is typed so far; Enter applies it, Esc drops it. `error` says why Enter was refused. */
  typing: { field: TypingField; text: string; error?: string } | null;
}

export const startLog = (commits: GitCommit[], more: boolean, filter: LogFilter = NO_FILTER): GitLogState => ({ commits, more, sel: 0, filter, typing: null });

const base = (id: string) => `/api/panes/${encodeURIComponent(id)}/git`;

/** The page of the log that starts after `skip` commits, newest first. */
export const logPath = (id: string, skip: number, filter: LogFilter = NO_FILTER): string => `${base(id)}/log?${logQuery(filter, skip, LOG_PAGE)}`;

/** One commit's message and files; with `path`, that file's diff in the commit. */
export const commitPath = (id: string, hash: string, path?: string): string =>
  `${base(id)}/commit?hash=${encodeURIComponent(hash)}${path ? `&path=${encodeURIComponent(path)}` : ""}`;

/**
 * ↑↓ choose a commit; "open" shows it, "older" asks for the next page, "reload" reads the newest page again, "search" reads it for
 * the filter just set. `/` types words, `f` a file, `d` the first day and `u` the last, as the phone's filter box does; Esc drops a
 * set filter before it leaves.
 */
export function logKey(s: GitLogState, k: string, page: number): "back" | "open" | "older" | "reload" | "search" | null {
  const last = Math.max(0, s.commits.length - 1);
  const half = Math.max(1, Math.floor(page / 2));
  if (s.typing) {
    if (k === "esc") s.typing = null;
    else if (k === "enter") {
      const error = refusal(s.filter, s.typing.field, s.typing.text);
      if (error) {
        s.typing.error = error;
        return null;
      }
      s.filter = { ...s.filter, [s.typing.field]: s.typing.text.trim() };
      s.typing = null;
      return "search";
    } else {
      if (k === "backspace") s.typing.text = [...s.typing.text].slice(0, -1).join("");
      else if ([...k].length === 1) s.typing.text += k;
      else return null;
      delete s.typing.error;
    }
    return null;
  }
  const field = FIELD_KEY[k];
  if (field) {
    s.typing = { field, text: s.filter[field] };
    return null;
  }
  if (k === "esc" && activeFilters(s.filter)) {
    s.filter = NO_FILTER;
    return "search";
  }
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
  const head = s.typing || activeFilters(s.filter) ? [filterRow(s, w)] : [];
  if (!s.commits.length) return [...head, t.muted(`  ${noMatch(s.filter).replace("No commits yet.", "No commits here yet.")}`)];
  const room = Math.max(1, Math.floor((rows - head.length) / 2));
  const first = windowStart(s.sel, s.commits.length, room * 2, 2);
  return [...head, ...s.commits.slice(first, first + room).flatMap((c, n) => {
    const on = first + n === s.sel;
    const refs = c.refs.length ? `  ${t.cyan(c.refs.join(" "))}` : "";
    return [
      selectRow(`${t.fg(c.subject)}${refs}`, on, w),
      selectRow(`  ${t.muted(`${c.short} · ${c.author} · ${commitAge(c.date, now)}`)}`, on, w),
    ];
  })];
}

/** The box being typed in, or the words and file the list is narrowed to. */
function filterRow(s: GitLogState, w: number): string {
  if (s.typing) return paintRow(`${t.cyan(FIELD_LABEL[s.typing.field])}${t.fg(s.typing.text)}${t.cyan("▌")}`, w, PALETTE.darkTitanium);
  const parts = (["query", "path", "since", "until"] as const).filter((f) => s.filter[f].trim()).map((f) => `${t.cyan(FIELD_LABEL[f])}${t.fg(s.filter[f].trim())}`);
  return paintRow(parts.join(" "), w, PALETTE.darkTitanium);
}

const TYPING_HELP: Record<TypingField, string> = {
  query: "words from the message, author or hash",
  path: "a file or folder",
  since: "the first day, like 2026-12-31, or nothing for no start",
  until: "the last day, like 2026-12-31, or nothing for no end",
};

export const logHint = (s: GitLogState): string =>
  s.typing
    ? s.typing.error ? `needs ${s.typing.error} · Esc cancel` : `type ${TYPING_HELP[s.typing.field]} · Enter filter · Esc cancel`
    : `↑↓ choose · Enter open${s.more ? " · o older" : ""} · / words · f file · d from · u to${activeFilters(s.filter) ? " · Esc clear" : ""} · r again · q back`;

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
