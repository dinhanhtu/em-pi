// Fetch, pull and push for the pane's project. Nothing here can rewrite history or merge: a pull only fast-forwards, a push
// never forces, and anything else is git's refusal shown as it is, to be sorted out in a terminal.

import { git, readStatus, refusal } from "./git-run.ts";

const NETWORK_TIMEOUT_MS = 120_000; // a slow remote, or a pre-push hook

type Done = { ok: true; message: string } | { ok: false; error: string; status: number };

const refused = (r: { err: string; out: string }, what: string): Done => ({ ok: false, error: refusal(r, `${what} failed.`), status: 409 });
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function syncAction(root: string, action: "push" | "pull" | "fetch"): Promise<Done> {
  if (action === "fetch") {
    const r = await git(root, ["fetch", "-q", "--prune"], NETWORK_TIMEOUT_MS);
    return r.ok ? { ok: true, message: "Fetched." } : refused(r, "Fetch");
  }
  const status = await readStatus(root);
  if (!status) return { ok: false, error: "Could not read the repository.", status: 502 };
  if (!status.branch) return { ok: false, error: "HEAD is detached: switch to a branch first.", status: 409 };

  if (action === "pull") {
    const before = (await git(root, ["rev-parse", "-q", "--verify", "HEAD"])).out.trim();
    const r = await git(root, ["pull", "-q", "--ff-only"], NETWORK_TIMEOUT_MS);
    if (!r.ok) return refused(r, "Pull");
    const after = (await git(root, ["rev-parse", "HEAD"])).out.trim();
    if (after === before) return { ok: true, message: "Already up to date." };
    const n = Number((await git(root, ["rev-list", "--count", before ? `${before}..${after}` : after])).out.trim()) || 0;
    return { ok: true, message: `Pulled ${plural(n, "commit")}.` };
  }

  // A branch with no upstream goes to origin and tracks it from then on; with one, plain push follows git's own settings.
  let args = ["push", "-q"];
  if (!status.upstream) {
    if (!(await git(root, ["remote"])).out.split("\n").includes("origin")) return { ok: false, error: "This branch has no upstream and there is no origin remote.", status: 409 };
    args = ["push", "-q", "-u", "origin", status.branch];
  }
  const r = await git(root, args, NETWORK_TIMEOUT_MS);
  if (!r.ok) return refused(r, "Push");
  if (!status.upstream) return { ok: true, message: `Pushed ${status.branch} to origin.` };
  return { ok: true, message: status.ahead ? `Pushed ${plural(status.ahead, "commit")} to ${status.upstream}.` : "Already up to date." };
}
