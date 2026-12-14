import { useState } from "react";
import { statusWord } from "../git.ts";
import type { GitFile } from "../types.ts";
import { GitDiff } from "./GitDiff.tsx";

/** A titled list of changed files: the path opens its diff, the button moves it between staged and not. */
export function GitFiles({ title, files, side, base, busy, actionLabel, onAct, onAll, allLabel }: {
  title: string;
  files: GitFile[];
  side: "index" | "worktree";
  base: string;
  busy: boolean;
  actionLabel: string;
  onAct: (path: string) => void;
  onAll?: () => void;
  allLabel?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  if (!files.length) return null;
  return (
    <section className="git-section" aria-label={title}>
      <div className="git-section-head">
        <h2>{title} <small>{files.length}</small></h2>
        {onAll && <button disabled={busy} onClick={onAll}>{allLabel}</button>}
      </div>
      {files.map((f) => {
        const letter = side === "index" ? f.index : f.worktree;
        return (
          <div key={f.path} className="git-file">
            <div className="git-file-row">
              <span className={`git-letter l-${letter === "?" ? "U" : letter}`} title={statusWord(letter)} aria-label={statusWord(letter)}>{letter}</span>
              <button className="git-path" data-track="Show a file's diff" aria-expanded={open === f.path} onClick={() => setOpen(open === f.path ? null : f.path)}>
                {f.from ? `${f.from} → ${f.path}` : f.path}
              </button>
              <button disabled={busy} onClick={() => onAct(f.path)}>{actionLabel}</button>
            </div>
            {open === f.path && <GitDiff url={`${base}/diff?path=${encodeURIComponent(f.path)}&staged=${side === "index" ? 1 : 0}`} path={f.path} />}
          </div>
        );
      })}
    </section>
  );
}
