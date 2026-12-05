import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { commitAge, statusWord } from "../git.ts";
import { usePoll } from "../hooks.ts";
import type { GitCommit, GitCommitDetail } from "../types.ts";
import { GitDiff } from "./GitDiff.tsx";

const PAGE = 30;

/** One commit opened: its message, the files it changed, and each file's change on tap. */
function CommitFiles({ base, hash }: { base: string; hash: string }) {
  const d = usePoll<{ commit: GitCommitDetail }>(`${base}/commit?hash=${hash}`);
  const [open, setOpen] = useState<string | null>(null);
  if (d.error) return <div className="error" role="alert">{d.error}</div>;
  if (!d.data) return <div className="notice">Loading…</div>;
  const { body, files } = d.data.commit;
  return (
    <div className="git-commit-open">
      {body && <p className="git-commit-body">{body}</p>}
      {!files.length && <div className="notice">No file changes (an empty or merge commit).</div>}
      {files.map((f) => (
        <div key={`${f.status}${f.from ?? ""}${f.path}`} className="git-file">
          <div className="git-file-row">
            <span className={`git-letter l-${f.status}`} title={statusWord(f.status)} aria-label={statusWord(f.status)}>{f.status}</span>
            <button className="git-path" aria-expanded={open === f.path} onClick={() => setOpen(open === f.path ? null : f.path)}>
              {f.from ? `${f.from} → ${f.path}` : f.path}
            </button>
          </div>
          {open === f.path && <GitDiff url={`${base}/commit?hash=${hash}&path=${encodeURIComponent(f.path)}`} path={f.path} />}
        </div>
      ))}
    </div>
  );
}

/** The current branch's history, newest first, a page at a time. */
export function GitLog({ base }: { base: string }) {
  const [commits, setCommits] = useState<GitCommit[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = async (skip: number) => {
    setLoading(true);
    try {
      const page = await get<{ commits: GitCommit[]; more: boolean }>(`${base}/log?skip=${skip}&limit=${PAGE}`);
      setCommits((have) => (skip === 0 ? page.commits : [...have, ...page.commits]));
      setMore(page.more);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load(0);
  }, [base]);

  return (
    <section className="git-log" aria-label="History">
      {error && <div className="error" role="alert">{error}</div>}
      {!loading && !error && !commits.length && <div className="notice">No commits yet.</div>}
      {commits.map((c) => (
        <div key={c.hash} className="git-commit-row">
          <button className="git-commit-head" aria-expanded={open === c.hash} onClick={() => setOpen(open === c.hash ? null : c.hash)}>
            <span className="git-commit-subject">{c.subject || "(no message)"}</span>
            <small>{c.short} · {c.author} · {commitAge(c.date)}</small>
            {c.refs.length > 0 && <span className="git-refs">{c.refs.map((r) => <em key={r}>{r}</em>)}</span>}
          </button>
          {open === c.hash && <CommitFiles base={base} hash={c.hash} />}
        </div>
      ))}
      {loading && <div className="notice">Loading…</div>}
      {more && !loading && <button className="git-more" onClick={() => void load(commits.length)}>Older commits</button>}
    </section>
  );
}
