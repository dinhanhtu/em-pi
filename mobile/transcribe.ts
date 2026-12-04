// Speech to text for the message box. The phone records, turns the clip into a 16 kHz mono WAV and posts it; whisper.cpp runs
// here, so the audio never leaves this machine. One clip at a time: a second request while one is running is refused.

import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { availableParallelism, homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { Failure } from "./screen.ts";

export const MAX_SECONDS = 120;
export const RATE = 16000;
export const MAX_WAV_BYTES = 44 + MAX_SECONDS * RATE * 2 + 4096;
const TIMEOUT_MS = 90_000;

export type Run = (cmd: string[], timeoutMs: number) => Promise<{ code: number | null; stdout: string; stderr: string }>;
type Env = Record<string, string | undefined>;

export const modelPath = (env: Env = process.env): string => env.EM_PI_WHISPER_MODEL || join(homedir(), ".cache", "em-pi", "whisper", "ggml-small.en-q5_1.bin");
export const whisperBin = (env: Env = process.env): string | null => env.EM_PI_WHISPER_BIN || Bun.which("whisper-cli");

/** What stands in the way of dictation on this machine, or null when it can run. */
export function voiceProblem(env: Env = process.env): string | null {
  if (!whisperBin(env)) return "whisper-cli is not installed on this machine (or set EM_PI_WHISPER_BIN).";
  if (!existsSync(modelPath(env))) return `No whisper.cpp model at ${modelPath(env)} (or set EM_PI_WHISPER_MODEL).`;
  return null;
}

/** Seconds of audio in a 16 kHz mono 16-bit PCM WAV, or null when the bytes are anything else. */
export function wavSeconds(b: Uint8Array): number | null {
  const tag = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b.length < 44 || !tag(0, "RIFF") || !tag(8, "WAVE")) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let format = false;
  for (let at = 12; at + 8 <= b.length; ) {
    const size = v.getUint32(at + 4, true);
    if (tag(at, "fmt ")) {
      format = size >= 16 && at + 24 <= b.length && v.getUint16(at + 8, true) === 1 && v.getUint16(at + 10, true) === 1 && v.getUint32(at + 12, true) === RATE && v.getUint16(at + 22, true) === 16;
    } else if (tag(at, "data")) {
      return format ? Math.min(size, b.length - at - 8) / (RATE * 2) : null;
    }
    at += 8 + size + (size & 1);
  }
  return null;
}

/** whisper writes [BLANK_AUDIO], (music) and the like for silence and noise; none of that belongs in a message. */
export function cleanTranscript(raw: string): string {
  return raw.replace(/\[[^\]]{0,40}\]/g, " ").replace(/\([^)]{0,30}\)/g, (m) => (/\d|[,.!?]/.test(m) ? m : " ")).replace(/\s+/g, " ").trim();
}

const spawnRun: Run = async (cmd, timeoutMs) => {
  const p = Bun.spawn(cmd, { stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const timer = setTimeout(() => p.kill(), timeoutMs);
  try {
    const [stdout, stderr] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    return { code: await p.exited, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
};

let running = false;

export async function transcribe(wav: Uint8Array, env: Env = process.env, run: Run = spawnRun): Promise<{ ok: true; text: string } | Failure> {
  const seconds = wavSeconds(wav);
  if (seconds === null) return { ok: false, error: "Send a 16 kHz mono 16-bit WAV.", status: 415 };
  if (seconds > MAX_SECONDS) return { ok: false, error: `A clip is at most ${MAX_SECONDS} seconds.`, status: 413 };
  const problem = voiceProblem(env);
  if (problem) return { ok: false, error: `Voice input is not set up: ${problem}`, status: 501 };
  if (running) return { ok: false, error: "Already transcribing a clip; try again in a moment.", status: 429 };
  running = true;
  const dir = await mkdtemp(join(tmpdir(), "em-pi-voice-"));
  try {
    const file = join(dir, "clip.wav");
    await Bun.write(file, wav);
    const threads = String(Math.min(8, availableParallelism()));
    const out = await run([whisperBin(env)!, "-m", modelPath(env), "-f", file, "-nt", "-np", "-l", env.EM_PI_WHISPER_LANG || "en", "-t", threads], TIMEOUT_MS);
    if (out.code !== 0) return { ok: false, error: `whisper failed: ${out.stderr.trim().split("\n").pop() || `exit ${out.code}`}`, status: 502 };
    return { ok: true, text: cleanTranscript(out.stdout) };
  } finally {
    running = false;
    await rm(dir, { recursive: true, force: true });
  }
}
