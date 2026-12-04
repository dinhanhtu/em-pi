import { usePoll } from "../hooks.ts";

/** One file's diff, coloured by line. */
export function GitDiff({ base, path, staged }: { base: string; path: string; staged: boolean }) {
  const d = usePoll<{ diff: string; truncated: boolean }>(`${base}/diff?path=${encodeURIComponent(path)}&staged=${staged ? 1 : 0}`);
  if (d.error) return <div className="error" role="alert">{d.error}</div>;
  if (!d.data) return <div className="notice">Loading…</div>;
  if (!d.data.diff) return <div className="notice">No textual changes.</div>;
  return (
    <pre className="git-diff" aria-label={`Changes in ${path}`}>
      {d.data.diff.split("\n").map((line, i) => (
        <span key={i} className={line.startsWith("+") && !line.startsWith("+++") ? "add" : line.startsWith("-") && !line.startsWith("---") ? "del" : line.startsWith("@@") ? "hunk" : ""}>{line + "\n"}</span>
      ))}
      {d.data.truncated && <span className="hunk">… cut here; the rest is in the terminal.</span>}
    </pre>
  );
}

