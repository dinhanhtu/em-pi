// Commit history for the pane's project: a page of the current branch's log, one commit's files, one file's change in it.
// Read-only. A commit is named by hash and checked against the repository before git is asked about it.

import { git } from "./git-run.ts";

const MAX_PAGE = 100;
const MAX_DIFF = 60_000;
const FS = "\x1f";
const RS = "\x1e";
const HASH_RE = /^[0-9a-f]{7,64}$/;

export interface Commit {
  hash: string;
  short: string;
  author: string;
  /** Author date, ISO 8601. */
  date: string;
  /** Branches and tags pointing at it, as `git log --decorate` names them ("HEAD -> main", "tag: v1"). */
  refs: string[];
  subject: string;
}

export interface CommitFile {
  path: string;
  /** The old name of a rename or copy. */
  from?: string;
  /** Status letter: A, M, D, R, C or T. */
  status: string;
}

export interface CommitDetail extends Commit {
  body: string;
  files: CommitFile[];
}

const FIELDS = ["%H", "%h", "%an", "%aI", "%D", "%s"].join(FS);
const FORMAT = FIELDS + RS;

function parseCommit(rec: string): Commit {
  const [hash, short, author, date, refs, subject] = rec.split(FS);
  return { hash: hash!, short: short!, author: author!, date: date!, refs: refs ? refs.split(", ") : [], subject: subject ?? "" };
}

const MAX_QUERY = 200;
const MAX_HITS = 1000;

/** A search text git can be given safely: trimmed, one line, not empty, not longer than MAX_QUERY; otherwise null. */
export function cleanQuery(q: string | null): string | null {
  const t = (q ?? "").replace(/\s+/g, " ").trim();
  return t && t.length <= MAX_QUERY ? t : null;
}

/**
 * Hashes of commits whose message or author (name or email) contains `q`, any case, as plain text, newest first. git ANDs
 * --grep with --author, so each is its own query and the hits are merged by commit time (a tie keeps each query's own log
 * order, message hits first). At most MAX_HITS per query; `capped` says one was cut.
 */
async function searchHashes(root: string, q: string): Promise<{ hashes: string[]; capped: boolean }> {
  const find = async (flag: string) => {
    const r = await git(root, ["log", "--no-color", "-i", "-F", `--${flag}=${q}`, "--format=%H %ct", "-n", String(MAX_HITS)]);
    return r.out.split("\n").filter(Boolean).map((l) => l.split(" ") as [string, string]);
  };
  const [byMessage, byAuthor] = await Promise.all([find("grep"), find("author")]);
  const seen = new Set<string>();
  const hits = [...byMessage, ...byAuthor].filter(([h]) => !seen.has(h) && seen.add(h));
  hits.sort((x, y) => Number(y[1]) - Number(x[1]));
  return { hashes: hits.map(([h]) => h), capped: byMessage.length >= MAX_HITS || byAuthor.length >= MAX_HITS };
}

/** One page of the log from HEAD, newest first; with `query`, only the commits matching it. `more` says whether older ones remain. */
export async function listLog(root: string, skip: number, limit: number, query?: string): Promise<{ commits: Commit[]; more: boolean; capped?: boolean }> {
  const n = Math.min(Math.max(1, limit), MAX_PAGE);
  const from = Math.max(0, skip);
  const fmt = ["--no-color", "--no-show-signature", "--decorate=short", `--format=${FORMAT}`];
  const parse = (out: string) => out.split(RS).map((s) => s.replace(/^\n/, "")).filter(Boolean).map(parseCommit);
  if (query) {
    const found = await searchHashes(root, query);
    if (!found.hashes.length) return { commits: [], more: false };
    const page = found.hashes.slice(from, from + n);
    // --no-walk=unsorted shows exactly these commits in the order given.
    const r = page.length ? await git(root, ["log", ...fmt, "--no-walk=unsorted", ...page]) : null;
    return { commits: r?.ok ? parse(r.out) : [], more: found.hashes.length > from + n, ...(found.capped ? { capped: true } : {}) };
  }
  // One extra row tells whether there is another page. A repository with no commits makes git fail: an empty log.
  const r = await git(root, ["log", ...fmt, `--skip=${from}`, "-n", String(n + 1)]);
  if (!r.ok) return { commits: [], more: false };
  const all = parse(r.out);
  return { commits: all.slice(0, n), more: all.length > n };
}

/** `--name-status -z` of a commit against its first parent (the root commit against nothing): "M\0path\0", "R100\0old\0new\0". */
export function parseNameStatus(raw: string): CommitFile[] {
  const parts = raw.split("\0").filter((p, i, a) => p !== "" || i < a.length - 1);
  const files: CommitFile[] = [];
  for (let i = 0; i < parts.length; ) {
    const status = parts[i++]!.trim();
    if (!status) continue;
    const letter = status[0]!;
    if (letter === "R" || letter === "C") {
      const from = parts[i++];
      const path = parts[i++];
      if (from !== undefined && path !== undefined) files.push({ path, from, status: letter });
    } else {
      const path = parts[i++];
      if (path !== undefined) files.push({ path, status: letter });
    }
  }
  return files;
}

const SHOW = ["show", "--no-color", "--no-ext-diff", "--no-textconv", "--first-parent", "--root", "-M"];

/** The full hash `ref` names as a commit in this repository, or null. */
async function resolveCommit(root: string, ref: string): Promise<string | null> {
  if (!HASH_RE.test(ref)) return null;
  const r = await git(root, ["rev-parse", "--verify", "-q", `${ref}^{commit}`]);
  return r.ok ? r.out.trim() : null;
}

export async function commitDetail(root: string, ref: string): Promise<CommitDetail | null> {
  const hash = await resolveCommit(root, ref);
  if (!hash) return null;
  const [head, files] = await Promise.all([
    git(root, ["show", "-s", "--no-color", "--no-show-signature", "--decorate=short", `--format=${FIELDS}${FS}%b`, hash]),
    git(root, [...SHOW, "--format=", "--name-status", "-z", hash]),
  ]);
  if (!head.ok) return null;
  const fields = head.out.split(FS);
  return { ...parseCommit(fields.slice(0, 6).join(FS)), body: fields.slice(6).join(FS).trim(), files: files.ok ? parseNameStatus(files.out) : [] };
}

/** One file's change in a commit. Only a path the commit lists is accepted, and git reads it literally (no globs). */
export async function commitFileDiff(root: string, ref: string, path: string): Promise<{ ok: true; diff: string; truncated: boolean } | { ok: false; error: string }> {
  const detail = await commitDetail(root, ref);
  if (!detail) return { ok: false, error: "No such commit." };
  if (!detail.files.some((f) => f.path === path)) return { ok: false, error: "That file is not in this commit." };
  const r = await git(root, ["--literal-pathspecs", ...SHOW, "--format=", detail.hash, "--", path]);
  if (!r.ok) return { ok: false, error: r.err.slice(0, 300) || "git show failed." };
  return { ok: true, diff: r.out.slice(0, MAX_DIFF), truncated: r.out.length > MAX_DIFF };
}
