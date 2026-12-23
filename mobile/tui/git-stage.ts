// Moving files between the Git screen's groups and committing what is staged, with the same `POST /api/panes/<id>/git`
// actions the phone's Stage, Unstage, Stage all, Unstage all and Commit buttons send. Nothing here discards a change.

import { gitSections } from "../web/src/git.ts";
import type { GitRepo } from "../web/src/types.ts";
import type { GitPick } from "./git.ts";

export interface GitMove {
  body: { action: "stage" | "unstage"; paths: string[] } | { action: "stage-all" | "unstage-all" };
  said: string;
}

/** `s` on a file: a staged one goes back, anything else (changed, untracked, conflicted) is staged. */
export function moveFile(p: GitPick): GitMove {
  const action = p.staged ? "unstage" : "stage";
  return { body: { action, paths: [p.path] }, said: `${p.staged ? "Unstaged" : "Staged"} ${p.path}.` };
}

/** `a` stages everything, `u` unstages everything; null for any other key. */
export function moveAll(k: string): GitMove | null {
  if (k === "a") return { body: { action: "stage-all" }, said: "Staged everything." };
  if (k === "u") return { body: { action: "unstage-all" }, said: "Unstaged everything." };
  return null;
}

/** How many files a commit would take, the number the phone's *Commit N files* button names. */
export const stagedCount = (repo: GitRepo | null): number => (repo ? gitSections(repo.files).staged.length : 0);

/** One key while the commit message is typed; the caller keeps the text and sends it on "send". */
export function messageKey(text: string, k: string): { text: string; step: "typing" | "send" | "cancel" } {
  if (k === "esc") return { text, step: "cancel" };
  if (k === "enter") return { text, step: text.trim() ? "send" : "typing" };
  if (k === "backspace") return { text: [...text].slice(0, -1).join(""), step: "typing" };
  return { text: [...k].length === 1 ? text + k : text, step: "typing" };
}
