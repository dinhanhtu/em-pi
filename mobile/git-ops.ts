// Git for the pane's project: status, branches, one file's diff, and the few changes the phone may make (stage, unstage,
// switch or create a branch). git runs without a shell, in the repository root, and every path or branch name it is given
// is checked against what git itself lists first.

import { parseStatus, type GitStatus } from "./git-status.ts";

const TIMEOUT_MS = 15_000;
const COMMIT_TIMEOUT_MS = 120_000; // a commit runs the repository's hooks
const MAX_MESSAGE = 4000;
const MAX_DIFF = 60_000;
const MAX_PATHS = 200;

interface Ran {
  ok: boolean;
  out: string;
  err: string;
}

async function git(root: string, args: string[], timeout = TIMEOUT_MS): Promise<Ran> {
  // Optional locks off: a read here must not make the agent's own git wait or fail on index.lock.
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" };
  try {
    const p = Bun.spawn(["git", "-C", root, ...args], { env, stdout: "pipe", stderr: "pipe", stdin: "ignore", timeout });
    const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    return { ok: code === 0, out, err: err.trim().slice(0, 2000) };
  } catch (e) {
    return { ok: false, out: "", err: (e as Error).message };
  }
}

/** The repository's top directory for a working directory, or null outside one. */
export async function repoRoot(cwd: string): Promise<string | null> {
  const r = await git(cwd, ["rev-parse", "--show-toplevel"]);
  return r.ok ? r.out.trim() || null : null;
}

export async function readStatus(root: string): Promise<GitStatus | null> {
  const r = await git(root, ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=normal"]);
  return r.ok ? parseStatus(r.out) : null;
}

export interface Branch {
  name: string;
  current: boolean;
  upstream: string | null;
}

export async function listBranches(root: string): Promise<Branch[]> {
  const r = await git(root, ["for-each-ref", "--sort=-committerdate", "--format=%(HEAD)\t%(refname:short)\t%(upstream:short)", "refs/heads"]);
  return r.out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [head, name, upstream] = line.split("\t");
      return { name: name!, current: head === "*", upstream: upstream || null };
    });
}

/** One file's diff, staged (against HEAD) or not (against the index); an untracked file shows as all added. */
export async function fileDiff(root: string, status: GitStatus, path: string, staged: boolean): Promise<{ ok: true; diff: string; truncated: boolean } | { ok: false; error: string }> {
  const file = status.files.find((f) => f.path === path);
  if (!file) return { ok: false, error: "That file has no changes any more." };
  const base = ["diff", "--no-color", "--no-ext-diff", "--no-textconv"];
  const args = file.untracked ? [...base, "--no-index", "--", "/dev/null", path] : [...base, ...(staged ? ["--cached"] : []), "--", path];
  const r = await git(root, args);
  // --no-index exits 1 when the files differ.
  if (!r.ok && !(file.untracked && r.out)) return { ok: false, error: r.err.slice(0, 300) || "git diff failed." };
  return { ok: true, diff: r.out.slice(0, MAX_DIFF), truncated: r.out.length > MAX_DIFF };
}

export type GitAction =
  | { action: "stage"; paths: string[] }
  | { action: "unstage"; paths: string[] }
  | { action: "stage-all" }
  | { action: "unstage-all" }
  | { action: "commit"; message: string }
  | { action: "switch"; branch: string }
  | { action: "create"; branch: string };

/** Parses a request body into an action, or says what is wrong with it. */
export function parseAction(body: unknown): GitAction | string {
  const b = (body ?? {}) as { action?: unknown; paths?: unknown; branch?: unknown; message?: unknown };
  if (b.action === "stage-all" || b.action === "unstage-all") return { action: b.action };
  if (b.action === "stage" || b.action === "unstage") {
    const paths = Array.isArray(b.paths) ? b.paths : [];
    if (!paths.length || paths.length > MAX_PATHS || !paths.every((p) => typeof p === "string" && p.length > 0 && p.length < 1024)) return `Give 1-${MAX_PATHS} paths.`;
    return { action: b.action, paths: paths as string[] };
  }
  if (b.action === "commit") {
    const message = typeof b.message === "string" ? b.message.replace(/\r\n?/g, "\n").trim() : "";
    return message && message.length <= MAX_MESSAGE ? { action: "commit", message } : `Give a commit message of 1-${MAX_MESSAGE} characters.`;
  }
  if (b.action === "switch" || b.action === "create") {
    return typeof b.branch === "string" && b.branch.length > 0 && b.branch.length < 200 ? { action: b.action, branch: b.branch } : "Give a branch name.";
  }
  return "Unknown action.";
}

export async function applyAction(root: string, a: GitAction): Promise<{ ok: true; commit?: string } | { ok: false; error: string; status: number }> {
  const bad = (error: string, status = 400) => ({ ok: false as const, error, status });
  const done = (r: Ran) => (r.ok ? { ok: true as const } : bad(r.err.slice(0, 300) || "git failed.", 409));
  if (a.action === "commit") return commitStaged(root, a.message);
  if (a.action === "stage-all") return done(await git(root, ["add", "-A"]));
  if (a.action === "unstage-all") return done(await git(root, (await hasHead(root)) ? ["restore", "--staged", "."] : ["rm", "-r", "--cached", "-q", "."]));
  if (a.action === "stage" || a.action === "unstage") {
    const status = await readStatus(root);
    if (!status) return bad("Could not read the repository.", 502);
    const known = new Set(status.files.flatMap((f) => (f.from ? [f.path, f.from] : [f.path])));
    const unknown = a.paths.find((p) => !known.has(p));
    if (unknown !== undefined) return bad(`${unknown} has no changes any more.`, 409);
    if (a.action === "stage") return done(await git(root, ["add", "-A", "--", ...a.paths]));
    return done(await git(root, (await hasHead(root)) ? ["restore", "--staged", "--", ...a.paths] : ["rm", "-r", "--cached", "-q", "--", ...a.paths]));
  }
  if (a.action === "create") {
    if (a.branch.startsWith("-") || !(await git(root, ["check-ref-format", "--branch", a.branch])).ok) return bad("That is not a valid branch name.");
    if ((await listBranches(root)).some((b) => b.name === a.branch)) return bad("That branch already exists.", 409);
    return done(await git(root, ["switch", "-c", a.branch]));
  }
  if (!(await listBranches(root)).some((b) => b.name === a.branch)) return bad("No such local branch.", 404);
  return done(await git(root, ["switch", a.branch]));
}

const hasHead = async (root: string): Promise<boolean> => (await git(root, ["rev-parse", "--verify", "-q", "HEAD"])).ok;

/** Commits what is staged, with the repository's hooks and identity, as a terminal would; git's own refusal is the error. */
async function commitStaged(root: string, message: string): Promise<{ ok: true; commit: string } | { ok: false; error: string; status: number }> {
  const status = await readStatus(root);
  if (!status) return { ok: false, error: "Could not read the repository.", status: 502 };
  if (status.files.some((f) => f.conflict)) return { ok: false, error: "Resolve the conflicts first.", status: 409 };
  if (!status.files.some((f) => !f.untracked && f.index !== ".")) return { ok: false, error: "Nothing is staged.", status: 409 };
  const r = await git(root, ["commit", "-q", "-m", message], COMMIT_TIMEOUT_MS);
  if (!r.ok) {
    // A failed hook prints its output on either stream, and the end of it says why.
    const why = `${r.err}\n${r.out}`.trim();
    return { ok: false, error: why.slice(-500) || "git commit failed.", status: 409 };
  }
  return { ok: true, commit: (await git(root, ["rev-parse", "--short", "HEAD"])).out.trim() };
}
