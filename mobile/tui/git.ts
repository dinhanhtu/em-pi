// A pane's project as git sees it: the branch, its upstream, and every file git reports, grouped and named as the phone's
// Git view groups them (the grouping itself is web/src/git.ts, shared with the phone).

import { branchLine, filterGitFiles, gitSections, shortRemoteUrl } from "../web/src/git.ts";
import type { GitFile, GitRepo } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

/** A file row the cursor can stand on: its line in the screen, and which diff the phone would show for it. */
export interface GitPick {
  line: number;
  path: string;
  staged: boolean;
}

function section(title: string, files: GitFile[], side: "index" | "worktree", w: number, at: number, picks: GitPick[]): string[] {
  if (!files.length) return [];
  return [
    t.accent(`${title} (${files.length})`),
    ...files.map((f, i) => {
      // The letter git prints for this side; a conflict or an untracked file marks itself on both.
      const letter = f.conflict ? "U" : f.untracked ? "?" : side === "index" ? f.index : f.worktree;
      picks.push({ line: at + 1 + i, path: f.path, staged: side === "index" });
      return clip(`  ${t.yellow(letter)} ${t.fg(f.from ? `${f.from} → ${f.path}` : f.path)}`, w);
    }),
  ];
}

/** The Git screen's body with the file rows the cursor can choose, in the order they are listed. */
export function gitRows(repo: GitRepo | null, w: number, filter = ""): { lines: string[]; picks: GitPick[] } {
  const picks: GitPick[] = [];
  if (!repo) return { lines: [t.muted("This pane is not in a git repository.")], picks };
  const files = filter.trim() ? filterGitFiles(repo.files, filter) : repo.files;
  const s = gitSections(files);
  const remotes = (repo.remotes ?? []).map((x) => `${x.name}: ${shortRemoteUrl(x.url)}`);
  const out = [t.bold(branchLine(repo)), t.muted(`${repo.name} · ${repo.root}`), ...(remotes.length ? [t.muted(remotes.join(" · "))] : []), ""];
  if (!repo.files.length) return { lines: [...out, t.green("Nothing to commit, working tree clean.")].map((l) => clip(l, w)), picks };
  if (!files.length) return { lines: [...out, t.muted("No changed files match.")].map((l) => clip(l, w)), picks };
  // The phone's Git tab lists conflicts by their working-tree side; staged files are the only ones read against the index.
  for (const [title, group, side] of [["Conflicts", s.conflicts, "worktree"], ["Staged", s.staged, "index"], ["Changes", s.changes, "worktree"], ["Untracked", s.untracked, "worktree"]] as const) {
    out.push(...section(title, group, side, w, out.length, picks));
  }
  return { lines: out.map((l) => clip(l, w)), picks };
}

/** The Git screen's body: where the repository is and how the branch stands, then each group, as the phone's Git tab lists it. */
export function gitLines(repo: GitRepo | null, w: number, filter = ""): string[] {
  return gitRows(repo, w, filter).lines;
}
