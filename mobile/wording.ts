// "Wording" for the message box: the draft is rewritten by the `wording` command (the Wording repo's CLI, backed by the same
// reply-helper the browser assistants use), so its prompts, model and helper token stay in one place and the phone needs
// no browser extension. The command is run on this computer; the phone only sends the draft and gets the rewrite back.

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const TONES = ["neutral", "professional", "simple", "casual", "formal", "meeting", "concise", "friendly", "academic"] as const;
export const DEFAULT_TONE = "neutral";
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

export async function rewriteDraft(text: string, tone: string, run: Run = exec): Promise<{ text?: string; error?: string; status: number }> {
  const clean = text.trim().slice(0, DRAFT_CHARS);
  if (!clean) return { error: "There is no message to reword.", status: 400 };
  if (!(TONES as readonly string[]).includes(tone)) return { error: `The tone is one of: ${TONES.join(", ")}.`, status: 400 };
  const r = await run(wordingBin(), ["--rewrite", "--tone", tone], clean);
  if (r.code === "ENOENT") return { error: "The wording command is not installed on the computer.", status: 502 };
  if (r.code === "timeout") return { error: "The wording helper took too long.", status: 502 };
  if (r.code !== 0) return { error: r.err.trim().split("\n")[0] || "The wording helper is not running.", status: 502 };
  const out = r.out.replace(/\r?\n$/, "");
  return out.trim() ? { text: out, status: 200 } : { error: "The wording helper returned nothing.", status: 502 };
}
