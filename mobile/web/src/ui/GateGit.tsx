import { statusWord } from "../git.ts";
import { usePoll } from "../hooks.ts";
import { gitLabel } from "../logic.ts";
import type { Pane } from "../types.ts";

interface Changes {
  git: (NonNullable<Pane["git"]> & { files: { path: string; letter: string }[] }) | null;
}

/** What the project is at while a "commit and push?" waits: the branch and how much is uncommitted; a tap lists the files. */
export function GateGit({ routine }: { routine: string }) {
  const git = usePoll<Changes>(`/api/routines/${encodeURIComponent(routine)}/git`, 5000).data?.git ?? null;
  const label = gitLabel(git);
  if (!git || !label) return null;
  const more = git.changed - git.files.length;
  if (git.files.length === 0) return <div className="sub">Project now: {label}</div>;
  return (
    <details className="sub">
      <summary style={{ minHeight: 44, display: "flex", alignItems: "center" }}>Project now: {label}</summary>
      {git.files.map((f) => (
        <div key={f.path} className="git-file-row">
          <span className={`git-letter l-${f.letter === "?" ? "U" : f.letter}`} title={statusWord(f.letter)} aria-label={statusWord(f.letter)}>{f.letter}</span>
          <span className="git-path" style={{ overflowWrap: "anywhere" }}>{f.path}</span>
        </div>
      ))}
      {more > 0 && <div>and {more} more</div>}
    </details>
  );
}
