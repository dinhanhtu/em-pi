import { useState } from "react";
import { statusWord } from "../git.ts";
import { usePoll } from "../hooks.ts";
import { gitLabel } from "../logic.ts";
import type { Pane } from "../types.ts";
import { GitDiff } from "./GitDiff.tsx";

interface Changes {
  git: (NonNullable<Pane["git"]> & { files: { path: string; letter: string }[] }) | null;
}

/** What the project is at while a "commit and push?" waits: the branch and how much is uncommitted; a tap lists the files, and a file opens its change. */
export function GateGit({ routine }: { routine: string }) {
  const git = usePoll<Changes>(`/api/routines/${encodeURIComponent(routine)}/git`, 5000).data?.git ?? null;
  const label = gitLabel(git);
  const [open, setOpen] = useState<string | null>(null);
  if (!git || !label) return null;
  const more = git.changed - git.files.length;
  if (git.files.length === 0) return <div className="sub">Project now: {label}</div>;
  return (
    <details className="sub">
      <summary data-track="Project now" style={{ minHeight: 44, display: "flex", alignItems: "center" }}>Project now: {label}</summary>
      {git.files.map((f) => (
        <div key={f.path}>
          <div className="git-file-row">
            <span className={`git-letter l-${f.letter === "?" ? "U" : f.letter}`} title={statusWord(f.letter)} aria-label={statusWord(f.letter)}>{f.letter}</span>
            <button className="git-path" data-track="Show a file's diff" aria-expanded={open === f.path} style={{ overflowWrap: "anywhere", minHeight: 44 }} onClick={() => setOpen(open === f.path ? null : f.path)}>{f.path}</button>
          </div>
          {open === f.path && <GitDiff url={`/api/routines/${encodeURIComponent(routine)}/git/diff?path=${encodeURIComponent(f.path)}`} path={f.path} />}
        </div>
      ))}
      {more > 0 && <div>and {more} more</div>}
    </details>
  );
}
