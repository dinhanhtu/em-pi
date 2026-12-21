// A pane's project as git sees it: the branch, its upstream, and every file git reports, grouped and named as the phone's
// Git view groups them (the grouping itself is web/src/git.ts, shared with the phone).

import { branchLine, gitSections, shortRemoteUrl } from "../web/src/git.ts";
import type { GitFile, GitRepo } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

function section(title: string, files: GitFile[], side: "index" | "worktree", w: number): string[] {
  if (!files.length) return [];
  return [
    t.accent(`${title} (${files.length})`),
    ...files.map((f) => {
      // The letter git prints for this side; a conflict or an untracked file marks itself on both.
      const letter = f.conflict ? "U" : f.untracked ? "?" : side === "index" ? f.index : f.worktree;
      return clip(`  ${t.yellow(letter)} ${t.fg(f.from ? `${f.from} → ${f.path}` : f.path)}`, w);
    }),
  ];
}

/** The Git screen's body: where the repository is and how the branch stands, then each group, as the phone's Git tab lists it. */
export function gitLines(repo: GitRepo | null, w: number): string[] {
  if (!repo) return [t.muted("This pane is not in a git repository.")];
  const s = gitSections(repo.files);
  const remotes = (repo.remotes ?? []).map((x) => `${x.name}: ${shortRemoteUrl(x.url)}`);
  const out = [t.bold(branchLine(repo)), t.muted(`${repo.name} · ${repo.root}`), ...(remotes.length ? [t.muted(remotes.join(" · "))] : []), ""];
  if (!repo.files.length) return [...out, t.green("Nothing to commit, working tree clean.")].map((l) => clip(l, w));
  out.push(
    ...section("Conflicts", s.conflicts, "index", w),
    ...section("Staged", s.staged, "index", w),
    ...section("Changes", s.changes, "worktree", w),
    ...section("Untracked", s.untracked, "worktree", w),
  );
  return out.map((l) => clip(l, w));
}