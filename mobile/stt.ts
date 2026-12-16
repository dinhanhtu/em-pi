// Voice to text for the message box: the phone records a few seconds, this turns it into English the agent can read.
// Whisper runs on the host (no cloud, no key); Gemini is an option when a key is set. Either one transcribes and,
// for Vietnamese or any non-English speech, translates to English in the same pass, so the box always gets English.
// The recording is decoded to a 16 kHz mono wav (the one shape whisper.cpp reads), used, and deleted; nothing is kept.

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

export const MAX_BYTES = 10_000_000; // ~10 MB of opus is a minute or two; the page records short clips
const TIMEOUT_MS = 90_000;
const PARALLEL = 1; // whisper-small is one core for several seconds; a second tap waits its turn

export type Engine = "whisper" | "gemini";

const whisperBin = (): string | null => process.env.EM_PI_WHISPER ?? Bun.which("whisper-cli");
const whisperModel = (): string => process.env.EM_PI_WHISPER_MODEL ?? join(homedir(), ".cache", "whisper", "ggml-small.bin");
const geminiKey = (): string | null => process.env.EM_PI_GEMINI_KEY ?? null;
const geminiModel = (): string => process.env.EM_PI_GEMINI_MODEL ?? "gemini-2.5-flash";

// This host ships a working ffmpeg behind a broken one on PATH, so each candidate is run once and the first that
// answers `-version` is kept. The result is cached: resolving it costs a subprocess.
let ffmpegPath: string | null | undefined;
function ffmpeg(): string | null {
  if (ffmpegPath !== undefined) return ffmpegPath;
  const seen = [process.env.EM_PI_FFMPEG, "/run/current-system/sw/bin/ffmpeg", Bun.which("ffmpeg"), "/usr/bin/ffmpeg"];
  ffmpegPath = seen.filter((p): p is string => !!p).find(runs) ?? null;
  return ffmpegPath;
}
const runs = (p: string): boolean => {
  try {
    return Bun.spawnSync([p, "-version"], { stdout: "ignore", stderr: "ignore" }).exitCode === 0;
  } catch {
    return false;
  }
};

/** Which engines this host can run right now. Both need ffmpeg to decode the phone's recording. */
export function sttEngines(): Record<Engine, boolean> {
  const canDecode = ffmpeg() !== null;
  return {
    whisper: canDecode && whisperBin() !== null && existsSync(whisperModel()),
    gemini: canDecode && geminiKey() !== null,
  };
}

let running = 0;
const waiting: (() => void)[] = [];
async function slot(): Promise<() => void> {
  if (running >= PARALLEL) await new Promise<void>((r) => waiting.push(r));
  running++;
  return () => {
    running--;
    waiting.shift()?.();
  };
}

async function run(cmd: string, args: string[]): Promise<void> {
  const proc = Bun.spawn([cmd, ...args], { stdout: "ignore", stderr: "pipe" });
  const timer = setTimeout(() => proc.kill(), TIMEOUT_MS);
  const code = await proc.exited;
  clearTimeout(timer);
  if (code !== 0) {
    const err = (await new Response(proc.stderr).text()).trim().split("\n").pop() ?? String(code);
    throw new Error(`${cmd.split("/").pop()} failed: ${err}`);
  }
}

// Whisper emits bracketed non-speech markers ([BLANK_AUDIO], [music]); drop them and squeeze the gaps.
export const clean = (raw: string): string => raw.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();

/** True when the text still holds letters outside ASCII (Vietnamese, say), which English text does not. */
export const stillForeign = (text: string): boolean => /[^\x00-\x7F]/.test(text.replace(/[^\p{L}]/gu, ""));

/** Spoken audio -> English text. `engine` must be one that sttEngines() reports true. Throws on failure. */
export async function transcribe(audio: ArrayBuffer, engine: Engine): Promise<string> {
  if (audio.byteLength === 0) throw new Error("No audio.");
  if (audio.byteLength > MAX_BYTES) throw new Error("That recording is too long; keep it under a minute or two.");
  const ff = ffmpeg();
  if (!ff) throw new Error("This host cannot decode audio (ffmpeg is missing).");
  const release = await slot();
  const dir = mkdtempSync(join(tmpdir(), "em-pi-stt-"));
  try {
    const wav = join(dir, "a.wav");
    const input = join(dir, "in");
    writeFileSync(input, Buffer.from(audio));
    // Whatever the phone recorded (webm/opus or mp4/aac) -> 16 kHz mono wav. Levelled first: an Android mic records far quieter
    // than Safari's, and Whisper does worse on quiet speech. Levelling can only help, so if it leaves no words the clip is tried as recorded.
    const decode = (filter: string[]) => run(ff, ["-hide_banner", "-loglevel", "error", "-y", "-i", input, ...filter, "-ar", "16000", "-ac", "1", wav]);
    const say = () => (engine === "gemini" ? viaGemini(wav) : viaWhisper(wav, dir));
    await decode(["-af", "loudnorm=I=-18:TP=-2:LRA=11"]);
    let text = await say();
    if (!text) {
      await decode([]);
      text = await say();
    }
    // Only the numbers are logged (the recording itself is never kept), so a phone whose clips come out empty can be told apart: silent, or just unclear.
    if (!text) console.error(`stt: no words from ${audio.byteLength} bytes; ${await levels(ff, input)}`);
    return text;
  } finally {
    rmSync(dir, { recursive: true, force: true });
    release();
  }
}

/** "mean -31.2 dB, peak -9.8 dB" of a recording, for the log. */
async function levels(ff: string, file: string): Promise<string> {
  const p = Bun.spawn([ff, "-hide_banner", "-i", file, "-af", "volumedetect", "-f", "null", "-"], { stdout: "ignore", stderr: "pipe" });
  const err = await new Response(p.stderr).text();
  await p.exited;
  const num = (k: string) => err.match(new RegExp(`${k}: (-?[\\d.]+) dB`))?.[1];
  const dur = err.match(/Duration: ([\d:.]+)/)?.[1];
  return `${dur ?? "?"} long, mean ${num("mean_volume") ?? "?"} dB, peak ${num("max_volume") ?? "?"} dB`;
}

async function viaWhisper(wav: string, dir: string): Promise<string> {
  const bin = whisperBin();
  if (!bin) throw new Error("Whisper is not installed on this host.");
  const out = join(dir, "out");
  // --translate makes every language come out English; --language auto so the language is detected first.
  const pass = async (lang: string): Promise<string> => {
    await run(bin, ["-m", whisperModel(), "-f", wav, "-l", lang, "-tr", "-nt", "-np", "-otxt", "-of", out]);
    return clean(readFileSync(`${out}.txt`, "utf8"));
  };
  const text = await pass("auto");
  // Translation sometimes does not take on a clip whose language was misjudged and the words come back untranslated.
  // English has no letters beyond ASCII, so any left means it did not translate: say it is Vietnamese and go again.
  return stillForeign(text) ? (await pass("vi")) || text : text;
}

async function viaGemini(wav: string): Promise<string> {
  const key = geminiKey();
  if (!key) throw new Error("No Gemini key is set on this host.");
  const body = {
    contents: [{
      parts: [
        { text: "Transcribe this audio. If the speech is not English, translate it to English. Reply with only the transcript, no quotes or notes." },
        { inlineData: { mimeType: "audio/wav", data: readFileSync(wav).toString("base64") } },
      ],
    }],
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel()}:generateContent?key=${key}`;
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error(`Gemini said ${r.status}.`);
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return clean(j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "");
}
