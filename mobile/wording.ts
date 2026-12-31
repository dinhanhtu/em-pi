// "Wording" for the message box: the draft is rewritten by the `wording` command (the Wording repo's CLI, backed by the same
// reply-helper the browser assistants use), so its prompts, model and helper token stay in one place and the phone needs
// no browser extension. The command is run on this computer; the phone only sends the draft and gets the rewrite back.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { TONES, type WordingIssue } from "./web/src/wordingTones.ts";

export const DRAFT_CHARS = 4000; // the same cap a reply gets for the helper
const TIMEOUT_MS = 25_000; // a rewrite is a model call

export type Run = (bin: string, args: string[], input: string) => Promise<{ out: string; err: string; code: number | string | null }>;

export function wordingBin(): string {
  if (process.env.WORDING_BIN) return process.env.WORDING_BIN;
  const local = join(homedir(), ".local", "bin", "wording");
  return existsSync(local) ? local : "wording";
}

const exec: Run = (bin, args, input) =>
  new Promise((resolve) => {
    const child = execFile(bin, args, { timeout: TIMEOUT_MS, maxBuffer: 512 * 1024 }, (e, out, err) => {
      const code = e ? ((e as NodeJS.ErrnoException).code ?? 1) : 0;
      resolve({ out, err, code: e?.killed ? "timeout" : code });
    });
    child.stdin?.end(input);
  });

/** Why a run of the command failed, in words for the screen; undefined when it succeeded. */
function failure(r: Awaited<ReturnType<Run>>): { error: string; status: number } | undefined {
  if (r.code === "ENOENT") return { error: "The wording command is not installed on the computer.", status: 502 };
  if (r.code === "timeout") return { error: "The wording helper took too long.", status: 502 };
  if (r.code !== 0) return { error: r.err.trim().split("\n")[0] || "The wording helper is not running.", status: 502 };
  return undefined;
}

export async function rewriteDraft(text: string, tone: string, run: Run = exec, language?: string): Promise<{ text?: string; error?: string; status: number }> {
  const clean = text.trim().slice(0, DRAFT_CHARS);
  if (!clean) return { error: "There is no message to reword.", status: 400 };
  if (!(TONES as readonly string[]).includes(tone)) return { error: `The tone is one of: ${TONES.join(", ")}.`, status: 400 };
  const lang = typeof language === "string" && /^[A-Za-z][A-Za-z -]{0,31}$/.test(language.trim()) ? language.trim() : "";
  const args = lang ? ["--rewrite", "--tone", tone, "--language", lang] : ["--rewrite", "--tone", tone];
  const r = await run(wordingBin(), args, clean);
  const bad = failure(r);
  if (bad) return bad;
  const out = r.out.replace(/\r?\n$/, "");
  return out.trim() ? { text: out, status: 200 } : { error: "The wording helper returned nothing.", status: 502 };
}

/** The draft's spelling, grammar, clarity and tone issues from `wording --check --json`, in the order they stand in the text. */
export async function checkDraft(text: string, run: Run = exec): Promise<{ issues?: WordingIssue[]; error?: string; status: number }> {
  const clean = text.trim().slice(0, DRAFT_CHARS);
  if (!clean) return { error: "There is no message to check.", status: 400 };
  const r = await run(wordingBin(), ["--check", "--json"], clean);
  const bad = failure(r);
  if (bad) return bad;
  let parsed: { issues?: unknown } | null = null;
  try {
    parsed = JSON.parse(r.out);
  } catch {}
  if (!parsed || !Array.isArray(parsed.issues)) return { error: "The wording helper returned nothing it could check.", status: 502 };
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const issues = parsed.issues
    .map((i: Record<string, unknown>) => ({ original: str(i?.original), suggestion: str(i?.suggestion), reason: str(i?.reason), severity: str(i?.severity) }))
    .filter((i) => i.original && i.suggestion !== i.original);
  return { issues, status: 200 };
}
