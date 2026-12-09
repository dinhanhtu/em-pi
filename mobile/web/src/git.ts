// How the git view groups and names a status. Kept out of the components so it is unit-tested with bun.

import { agoLabel, filterWords } from "./logic.ts";
import type { GitBranch, GitFile } from "./types.ts";

export interface GitSections {
  conflicts: GitFile[];
  staged: GitFile[];
  changes: GitFile[];
  untracked: GitFile[];
}

/** A file with both staged and unstaged edits is in both lists: each side is its own row, with its own button. */
export function gitSections(files: GitFile[]): GitSections {
  const out: GitSections = { conflicts: [], staged: [], changes: [], untracked: [] };
  for (const f of files) {
    if (f.conflict) out.conflicts.push(f);
    else if (f.untracked) out.untracked.push(f);
    else {
      if (f.index !== ".") out.staged.push(f);
      if (f.worktree !== ".") out.changes.push(f);
    }
  }
  return out;
}

const WORDS: Record<string, string> = { M: "modified", A: "added", D: "deleted", R: "renamed", C: "copied", T: "type changed", U: "conflict", "?": "untracked" };

/** The letter shown for a file on one side, and its name for a screen reader. */
export const statusWord = (letter: string): string => WORDS[letter] ?? letter;

/** Changed files whose path, previous name or status word contains every typed word (any case, any order). */
export function filterGitFiles(files: GitFile[], query: string): GitFile[] {
  return filterWords(files, query, (f) => `${f.path} ${f.from ?? ""} ${statusWord(f.index)} ${statusWord(f.worktree)}`);
}

/** Branches whose name or upstream contains every typed word (any case, any order). */
export function filterBranches(branches: GitBranch[], query: string): GitBranch[] {
  return filterWords(branches, query, (b) => `${b.name} ${b.upstream ?? ""}`);
}

/** "main · 2 ahead, 1 behind of origin/main"; "feat · up to date" with an upstream; just the name without one. */
export function branchLine(r: { branch: string | null; head: string | null; ahead: number; behind: number; upstream: string | null }): string {
  const name = r.branch ?? (r.head ? `detached at ${r.head}` : "no commits yet");
  if (!r.upstream) return name;
  const sync = [r.ahead ? `${r.ahead} ahead` : "", r.behind ? `${r.behind} behind` : ""].filter(Boolean).join(", ");
  return `${name} · ${sync ? `${sync} of ${r.upstream}` : "up to date"}`;
}

const DAY = 86_400_000;

/** "3h ago" for a recent commit, the date for an older one: a history reads in dates, not in "212d". */
export function commitAge(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "";
  return now - t < 30 * DAY ? agoLabel(t, now) : iso.slice(0, 10);
}

export interface LogFilter {
  query: string;
  path: string;
  since: string;
  until: string;
}

export const NO_FILTER: LogFilter = { query: "", path: "", since: "", until: "" };

/** How many of the filters are set, for the badge on the Filters button. */
export const activeFilters = (f: LogFilter): number => [f.query, f.path, f.since, f.until].filter((v) => v.trim()).length;

/** The log route's query string for a page of this filter; an empty field is left out. */
export function logQuery(f: LogFilter, skip: number, limit: number): string {
  const p = new URLSearchParams({ skip: String(skip), limit: String(limit) });
  if (f.query.trim()) p.set("q", f.query.trim());
  if (f.path.trim()) p.set("path", f.path.trim());
  if (f.since) p.set("since", f.since);
  if (f.until) p.set("until", f.until);
  return p.toString();
}

/** What an empty result says, naming what was asked for. */
export function noMatch(f: LogFilter): string {
  if (!activeFilters(f)) return "No commits yet.";
  const parts = [f.query.trim() && `“${f.query.trim()}”`, f.path.trim() && `in ${f.path.trim()}`, (f.since || f.until) && `${f.since || "the start"} to ${f.until || "today"}`].filter(Boolean);
  return `No commits match ${parts.join(", ")}.`;
}
