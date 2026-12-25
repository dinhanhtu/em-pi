// A natural voice from the host. English is Piper (a neural text-to-speech program) and Vietnamese is VieNeu (see tts-vieneu.ts); the
// text decides which. Each piece is kept on disk under a hash of the voice and text, so a repeated sentence (an alert heard twice,
// a pane reopened) costs nothing. Piper loads its model per run (about 1.3 s), so the page asks for short pieces and plays them as they arrive.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import { isVietnamese, vieneuAvailable, vieneuId, vieneuRun } from "./tts-vieneu.ts";

export const MAX_CHARS = 600; // the page sends a sentence or a few; a longer text is the page's to split
const KEEP = 300; // clips kept on disk
const PARALLEL = 2; // each run is one core for several seconds
const TIMEOUT_MS = 60_000;

const model = (): string => process.env.EM_PI_TTS_MODEL ?? join(CONFIG_DIR, "voices", "en_US-lessac-high.onnx");
const piper = (): string | null => process.env.EM_PI_PIPER ?? Bun.which("piper");
const cacheDir = (): string => process.env.EM_PI_TTS_CACHE ?? join(homedir(), ".cache", "em-pi", "tts");

/** One voice: its name in the cache key, whether this host has it, and how it writes the WAV of a text to a file. */
interface Engine {
  id: () => string;
  available: () => boolean;
  run: (text: string, dest: string) => Promise<void>;
}

async function piperRun(text: string, dest: string): Promise<void> {
  const proc = Bun.spawn([piper()!, "-m", model(), "-f", dest], { stdin: new Blob([text]), stdout: "ignore", stderr: "pipe" });
  const timer = setTimeout(() => proc.kill(), TIMEOUT_MS);
  const [code, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
  clearTimeout(timer);
  if (code !== 0 || !existsSync(dest)) throw new Error(`piper failed (${code}): ${err.trim().split("\n").pop() ?? ""}`);
}

const english: Engine = { id: model, available: () => existsSync(model()) && piper() !== null, run: piperRun };
const vietnamese: Engine = { id: vieneuId, available: vieneuAvailable, run: vieneuRun };
const engineFor = (text: string): Engine => (isVietnamese(text) ? vietnamese : english);

/** Whether this host can speak at all: a voice for some language is there. */
export const ttsAvailable = (): boolean => english.available() || vietnamese.available();

/** Whether this host has the voice `text` needs (Vietnamese and English have one each). */
export const canSpeak = (text: string): boolean => engineFor(text).available();

let running = 0;
const waiting: (() => void)[] = [];
const inflight = new Map<string, Promise<string>>();

async function slot(): Promise<() => void> {
  if (running >= PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running++;
  return () => {
    running--;
    waiting.shift()?.();
  };
}

function prune(dir: string): void {
  const files = readdirSync(dir).filter((f) => f.endsWith(".wav")).map((f) => ({ f, at: statSync(join(dir, f)).mtimeMs }));
  files.sort((a, b) => a.at - b.at);
  for (const { f } of files.slice(0, Math.max(0, files.length - KEEP))) rmSync(join(dir, f), { force: true });
}

async function run(engine: Engine, text: string, out: string): Promise<void> {
  const part = `${out}.${process.pid}.part`;
  try {
    await engine.run(text, part);
    renameSync(part, out);
  } catch (err) {
    rmSync(part, { force: true });
    throw err;
  }
}

/** The path of the WAV for `text`, made if it is not cached. Two askers of the same text share one run. */
export function speak(text: string): Promise<string> {
  const dir = cacheDir();
  const engine = engineFor(text);
  const file = join(dir, `${createHash("sha1").update(`${engine.id()}\n${text}`).digest("hex")}.wav`);
  if (existsSync(file)) return Promise.resolve(file);
  const known = inflight.get(file);
  if (known) return known;
  const job = (async () => {
    mkdirSync(dir, { recursive: true });
    const done = await slot();
    try {
      await run(engine, text, file);
      prune(dir);
      return file;
    } finally {
      done();
    }
  })().finally(() => inflight.delete(file));
  inflight.set(file, job);
  return job;
}
