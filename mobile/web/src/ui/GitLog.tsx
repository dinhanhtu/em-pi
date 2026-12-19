import { Fragment, useEffect, useRef, useState } from "react";
import { get } from "../api.ts";
import { activeFilters, commitAge, logQuery, NO_FILTER, noMatch, statusWord, type LogFilter } from "../git.ts";
import { usePoll } from "../hooks.ts";
import { dayHeadings } from "../sessionDays.ts";
import type { GitCommit, GitCommitDetail } from "../types.ts";
import { copyText } from "../clipboard.ts";
import { GitDiff } from "./GitDiff.tsx";
import { GitLogFilters } from "./GitLogFilters.tsx";

const PAGE = 30;

/** One commit opened: its message, copy actions, the files it changed, and each file's change on tap. */
function CommitFiles({ base, hash, subject, onPath }: { base: string; hash: string; subject: string; onPath: (path: string) => void }) {
  const d = usePoll<{ commit: GitCommitDetail }>(`${base}/commit?hash=${hash}`);
  const [open, setOpen] = useState<string | null>(null);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (d.error) return <div className="error" role="alert">{d.error}</div>;
  if (!d.data) return <div className="notice">Loading…</div>;
  const { body, files } = d.data.commit;
  const message = body ? `${subject}\n\n${body}` : subject;
  // Shut it is one chip; a tap lists the two copies, and using one shuts it and says "Copied" on the chip.
  const copy = async (text: string) => {
    setCopying(false);
    try {
      await copyText(text);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      window.alert((err as Error).message);
    }
  };
  return (
    <div className="git-commit-open">
      {body && <p className="git-commit-body">{body}</p>}
      <div className="actions">
        {!copying && <button className="chip-btn" aria-expanded={false} aria-live="polite" onClick={() => (subject || body ? setCopying(true) : void copy(hash))}>{copied ? "Copied" : subject || body ? `Copy \u25be` : "Copy hash"}</button>}
        {copying && (
          <>
            <button className="chip-btn" onClick={() => void copy(hash)}>Copy hash</button>
            <button className="chip-btn" onClick={() => void copy(message)}>Copy message</button>
            <button className="chip-btn" aria-label="Hide the list" onClick={() => setCopying(false)}>{"\u00d7"}</button>
          </>
        )}
      </div>
      {!files.length && <div className="notice">No file changes (an empty or merge commit).</div>}
      {files.map((f) => (
        <div key={`${f.status}${f.from ?? ""}${f.path}`} className="git-file">
          <div className="git-file-row">
            <span className={`git-letter l-${f.status}`} title={statusWord(f.status)} aria-label={statusWord(f.status)}>{f.status}</span>
            <button className="git-path" data-track="Show a file's diff" aria-expanded={open === f.path} onClick={() => setOpen(open === f.path ? null : f.path)}>
              {f.from ? `${f.from} → ${f.path}` : f.path}
            </button>
            <button onClick={() => onPath(f.path)} data-track="Only commits that changed a file" aria-label={`Only commits that changed ${f.path}`}>History</button>
          </div>
          {open === f.path && <GitDiff url={`${base}/commit?hash=${hash}&path=${encodeURIComponent(f.path)}`} path={f.path} />}
        </div>
      ))}
    </div>
  );
}

/** The current branch's history, newest first, a page at a time, narrowed by what the filters hold. */
export function GitLog({ base }: { base: string }) {
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [more, setMore] = useState(false);
  const [capped, setCapped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [draft, setDraft] = useState<LogFilter>(NO_FILTER);
  const [filter, setFilter] = useState<LogFilter>(NO_FILTER);
  const latest = useRef(0);

  // Wait for a pause in typing before asking git.
  useEffect(() => {
    const t = setTimeout(() => setFilter(draft), 300);
    return () => clearTimeout(t);
  }, [draft]);

  const load = async (skip: number) => {
    const mine = ++latest.current;
    setLoading(true);
    try {
      const page = await get<{ commits: GitCommit[]; more: boolean; capped?: boolean }>(`${base}/log?${logQuery(filter, skip, PAGE)}`);
      if (mine !== latest.current) return; // a newer filter is in flight
      setCommits((have) => (skip === 0 ? page.commits : [...have, ...page.commits]));
      setMore(page.more);
      setCapped(page.capped === true);
      setError(null);
    } catch (err) {
      if (mine === latest.current) {
        setCommits([]);
        setMore(false);
        setError((err as Error).message);
      }
    } finally {
      if (mine === latest.current) setLoading(false);
    }
  };
  useEffect(() => {
    setOpen(null);
    void load(0);
  }, [base, filter]);

  // A commit with a date git did not give in a form Date reads gets no heading rather than "Invalid Date".
  const days = dayHeadings(commits.map((c) => ({ id: c.hash, updated: Date.parse(c.date) })).filter((r) => !Number.isNaN(r.updated)));
  const n = activeFilters(draft);
  // "History" on a file of an open commit: the same view, narrowed to that file, with the filters shown.
  const onlyPath = (path: string) => {
    setShowFilters(true);
    setDraft((d) => ({ ...d, path }));
  };

  return (
    <section className="git-log" aria-label="History">
      <div className="git-log-bar">
        <button aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>{showFilters ? "Hide filters" : `Filters${n ? ` (${n})` : ""}`}</button>
        {n > 0 && !showFilters && <button onClick={() => setDraft(NO_FILTER)}>Clear</button>}
      </div>
      {showFilters && <GitLogFilters value={draft} onChange={setDraft} count={commits.length} names={() => commits.flatMap((c) => [c.author, c.subject])} />}
      {error && <div className="error" role="alert">{error}</div>}
      {!loading && !error && !commits.length && <div className="notice">{noMatch(filter)}</div>}
      {activeFilters(filter) > 0 && !loading && commits.length > 0 && <small className="git-log-count" role="status">{commits.length}{more ? "+" : ""} matching{capped ? " (the first 1000 of each kind)" : ""}</small>}
      {commits.map((c) => (
        <Fragment key={c.hash}>
        {days.has(c.hash) && <h3 className="sessions-sum day-head">{days.get(c.hash)}</h3>}
        <div className="git-commit-row">
          <button className="git-commit-head" data-track="Open a commit" aria-expanded={open === c.hash} onClick={() => setOpen(open === c.hash ? null : c.hash)}>
            <span className="git-commit-subject">{c.subject || "(no message)"}</span>
            <small>{c.short} · {c.author} · {commitAge(c.date)}</small>
            {c.refs.length > 0 && <span className="git-refs">{c.refs.map((r) => <em key={r}>{r}</em>)}</span>}
          </button>
          {open === c.hash && <CommitFiles base={base} hash={c.hash} subject={c.subject} onPath={onlyPath} />}
        </div>
        </Fragment>
      ))}
      {loading && <div className="notice">Loading…</div>}
      {more && !loading && <button className="git-more" onClick={() => void load(commits.length)}>Older commits</button>}
    </section>
  );
}
