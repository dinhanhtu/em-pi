// Pull, push and fetch from the Git screen, the `POST /api/panes/<id>/git` actions behind the phone's Pull and Push buttons.
// The server never merges, rewrites history or forces: a pull only fast-forwards, and git's refusal comes back in words.

import type { GitRepo } from "../web/src/types.ts";

export interface GitSync {
  body: { action: "pull" | "push" | "fetch" };
  /** The question asked before it runs; fetch only moves remote refs, so it runs at once. */
  ask?: string;
}

/** `p` pulls, `P` pushes, `f` fetches; null for any other key, or when the repository has no branch to pull or push. */
export function syncFor(k: string, repo: GitRepo | null): GitSync | null {
  if (k === "f") return repo ? { body: { action: "fetch" } } : null;
  if (!repo?.branch || (k !== "p" && k !== "P")) return null;
  // Both change something outside this terminal: a pull rewrites files an agent may be reading, a push publishes commits.
  if (k === "p") return { body: { action: "pull" }, ask: `Pull ${repo.upstream ?? "the upstream"} into ${repo.branch}? An agent working in this project will see its files change. (y/n)` };
  return { body: { action: "push" }, ask: `Push ${repo.branch} to ${repo.upstream ?? "origin"}? (y/n)` };
}
