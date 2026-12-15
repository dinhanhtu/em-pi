// One question to a headless omp: no tools, no memory, no session, an empty folder, so it can only answer. Shared by the
// features that write text from a prompt (routine drafts, the steward); the caller decides what the text may be used for.

import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type OneShot = { ok: true; out: string } | { ok: false; error: string };

export function askOmp(text: string, model: string | null, timeoutMs = 150_000): Promise<OneShot> {
  const cwd = mkdtempSync(join(tmpdir(), "em-oneshot-"));
  const args = ["-p", "--no-tools", "--no-session", "--no-extensions", "--no-skills", "--no-rules", "--no-context-files", "--no-lsp", "--no-title", ...(model ? ["--model", model] : []), text];
  return new Promise((done) => {
    const child = execFile(process.env.EM_ROUTINE_OMP_BIN || "omp", args, { cwd, timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (e, out, err) => {
      rmSync(cwd, { recursive: true, force: true });
      done(e ? { ok: false, error: `omp did not answer: ${String(err || e.message).trim().slice(0, 200)}` } : { ok: true, out: String(out) });
    });
    child.stdin?.end(); // omp -p waits for the end of a piped stdin before it starts
  });
}
