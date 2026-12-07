// Runs git without a shell, in a repository root, and reads its status. Shared by the git files.

import { parseStatus, type GitStatus } from "./git-status.ts";

export const TIMEOUT_MS = 15_000;

export interface Ran {
  ok: boolean;
  out: string;
  err: string;
}

export async function git(root: string, args: string[], timeout = TIMEOUT_MS): Promise<Ran> {
  // Optional locks off: a read here must not make the agent's own git wait or fail on index.lock.
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" };
  try {
    const p = Bun.spawn(["git", "-C", root, ...args], { env, stdout: "pipe", stderr: "pipe", stdin: "ignore", timeout });
    const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
    if (p.signalCode) return { ok: false, out, err: `git timed out after ${timeout / 1000} s.` };
    return { ok: code === 0, out, err: err.trim().slice(0, 2000) };
  } catch (e) {
    return { ok: false, out: "", err: (e as Error).message };
  }
}

export async function readStatus(root: string): Promise<GitStatus | null> {
  const r = await git(root, ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=normal"]);
  return r.ok ? parseStatus(r.out) : null;
}

/** The same without untracked files and with a short timeout, for the Panes list, which reads many folders in the background. */
export async function readStatusQuick(root: string): Promise<GitStatus | null> {
  const r = await git(root, ["status", "--porcelain=v2", "--branch", "-z", "--untracked-files=no"], 5000);
  return r.ok ? parseStatus(r.out) : null;
}

/** What git said when it refused, for the phone: its "hint:" advice (about commands to type) dropped, the end kept. */
export function refusal(r: { err: string; out: string }, fallback: string): string {
  const text = `${r.err}\n${r.out}`.split("\n").filter((l) => !l.startsWith("hint:")).join("\n").trim();
  return text.slice(-500) || fallback;
}
