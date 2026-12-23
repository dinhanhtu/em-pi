// What narrows the history view: a text in the message or author, a file or folder, a date range. Parsed from the query string
// into values git can be given safely; anything else is refused with a sentence for the phone.

export interface LogFilter {
  /** Plain text in the commit message or the author's name or email. */
  query?: string;
  /** A file or folder, relative to the repository root; commits that touched it. */
  path?: string;
  /** First and last day (YYYY-MM-DD, inclusive), in the server's time zone. */
  since?: string;
  until?: string;
}

const MAX_QUERY = 200;
const MAX_PATH = 500;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A search text git can be given safely: one line, trimmed, not empty, at most MAX_QUERY long; otherwise null. */
export function cleanQuery(q: string | null): string | null {
  const t = (q ?? "").replace(/\s+/g, " ").trim();
  return t && t.length <= MAX_QUERY ? t : null;
}

/** A real calendar day, or null: 2026-02-31 is not one (git would quietly read it as something else). */
export function cleanDay(d: string | null): string | null {
  const m = DAY_RE.exec(d ?? "");
  if (!m) return null;
  const t = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return t.getUTCFullYear() === +m[1]! && t.getUTCMonth() === +m[2]! - 1 && t.getUTCDate() === +m[3]! ? d : null;
}

/** A repository path as typed: no leading "./" or "/", no line breaks or NUL, not empty. Git decides whether it exists. */
export function cleanPath(p: string | null): string | null {
  const t = (p ?? "").replace(/^(\.\/|\/)+/, "");
  return t && t.length <= MAX_PATH && !/[\0\r\n]/.test(t) ? t : null;
}

/** The filter in a request's query string, or what is wrong with it. An absent or empty field filters nothing. */
export function parseLogFilter(params: URLSearchParams): LogFilter | string {
  const out: LogFilter = {};
  const q = params.get("q");
  if (q?.trim()) {
    const query = cleanQuery(q);
    if (!query) return `Search for at most ${MAX_QUERY} characters.`;
    out.query = query;
  }
  const path = params.get("path");
  if (path?.trim()) {
    const clean = cleanPath(path);
    if (!clean) return `Give a path of at most ${MAX_PATH} characters, on one line.`;
    out.path = clean;
  }
  for (const key of ["since", "until"] as const) {
    const v = params.get(key);
    if (!v) continue;
    const day = cleanDay(v);
    if (!day) return `${key === "since" ? "From" : "To"} must be a date like 2026-12-31.`;
    out[key] = day;
  }
  if (out.since && out.until && out.since > out.until) return "The first day is after the last day.";
  return out;
}

/**
 * git's arguments for the filter apart from the text: `global` goes before the subcommand (it makes git read the path
 * literally, no globs), `options` after it for the date range, and `pathspec` last.
 */
export function filterArgs(f: LogFilter): { global: string[]; options: string[]; pathspec: string[] } {
  return {
    global: f.path ? ["--literal-pathspecs"] : [],
    options: [...(f.since ? [`--since=${f.since} 00:00:00`] : []), ...(f.until ? [`--until=${f.until} 23:59:59`] : [])],
    pathspec: f.path ? ["--", f.path] : [],
  };
}
