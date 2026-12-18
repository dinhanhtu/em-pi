// One question to a headless omp: no tools, no memory, no session, an empty folder, so it can only answer. Shared by the
// features that write text from a prompt (routine drafts, the steward); the caller decides what the text may be used for.

import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

export type OneShot = { ok: true; out: string } | { ok: false; error: string };

/** The service starts with a minimal PATH that lacks ~/.local/bin, where agy lives, so look there before PATH. */
export function agyBin(): string {
  if (process.env.EM_AGY_BIN) return process.env.EM_AGY_BIN;
  const home = join(homedir(), ".local", "bin", "agy");
  return existsSync(home) ? home : "agy";
}

/** One question to agy (Antigravity) in plan mode, so it answers but does not edit; in an empty folder like askOmp. */
export function askAgy(text: string, model: string | null, timeoutMs = 150_000): Promise<OneShot> {
  const cwd = mkdtempSync(join(tmpdir(), "em-oneshot-"));
  // The prompt is attached to -p with "=": agy would otherwise take the next flag as the prompt.
  const args = ["--mode", "plan", "--output-format", "text", ...(model ? ["--model", model] : []), `-p=${text}`];
  return new Promise((done) => {
    const child = execFile(agyBin(), args, { cwd, timeout: timeoutMs, maxBuffer: 1024 * 1024 }, (e, out, err) => {
      rmSync(cwd, { recursive: true, force: true });
      done(e ? { ok: false, error: `agy did not answer: ${String(err || e.message).trim().slice(0, 200)}` } : { ok: true, out: String(out) });
    });
    child.stdin?.end();
  });
}

/** A model named "agy/<name>" is asked of agy; any other name (or none) of omp. */
export function askPlanner(text: string, model: string | null, timeoutMs = 150_000): Promise<OneShot> {
  return model?.startsWith("agy/") ? askAgy(text, model.slice(4), timeoutMs) : askOmp(text, model, timeoutMs);
}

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
