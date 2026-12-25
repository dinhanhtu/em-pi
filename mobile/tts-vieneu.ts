// The Vietnamese voice: VieNeu-TTS (the Rust build, github.com/vuisme/VieNeu-TTS-Rust) runs as a loopback `vieneu serve` this file starts on
// the first Vietnamese piece and keeps for the next ones. Unlike Piper it loads its model once per server, not once per clip, so a
// clip takes under a second. It frees the model's memory after a minute of quiet and loads it again on the next piece.

import type { Subprocess } from "bun";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

const START_TIMEOUT_MS = 60_000;
const SYNTH_TIMEOUT_MS = 60_000;
const IDLE_SECS = 60;

const bin = (): string | null => {
  const own = process.env.EM_PI_VIENEU ?? join(CONFIG_DIR, "vieneu", "vieneu");
  return existsSync(own) ? own : Bun.which("vieneu");
};
const port = (): string => process.env.EM_PI_VIENEU_PORT ?? "8891";
const voice = (): string => process.env.EM_PI_VIENEU_VOICE ?? "hai_dang";
const base = (): string => `http://127.0.0.1:${port()}`;

/**
 * Whether the text is Vietnamese: it has a letter that only Vietnamese writes (đ, ă, ơ, ư, a tone mark under or over a vowel, or on
 * a vowel with a hat or horn). The plain accents (à, é, ô…) are also French, Portuguese or Italian, so they do not count.
 * Vietnamese typed with no accents at all is read as English.
 */
export const isVietnamese = (text: string): boolean => /[đăơưạảẹẻẽịỉĩọỏụủũỵỷỹầấậẩẫềếệểễồốộổỗờớợởỡừứựửữằắặẳẵ]/i.test(text);

/** Names the voice in the cache key, so another voice never plays a clip made by this one. */
export const vieneuId = (): string => `vieneu:${voice()}`;

/** Whether this host has the `vieneu` program (the voice's model sits beside it). */
export const vieneuAvailable = (): boolean => bin() !== null;

let proc: Subprocess | null = null;
let starting: Promise<void> | null = null;

const healthy = (): Promise<boolean> =>
  fetch(`${base()}/health`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);

/** A server answers at the port: one this process started, or one a person runs (taken as it is, never stopped). */
function ensureRunning(): Promise<void> {
  starting ??= (async () => {
    if (await healthy()) return;
    const child = Bun.spawn([bin()!, "serve", "--host", "127.0.0.1", "--port", port(), "--model", "q8", "--idle-timeout", String(IDLE_SECS)], { stdout: "ignore", stderr: "ignore" });
    proc = child;
    child.unref(); // the server's exit, not this child, decides when the process ends
    let gone = false;
    void child.exited.then(() => {
      gone = true;
      if (proc === child) proc = null;
      starting = null; // a server that died is started again by the next piece
    });
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (gone) throw new Error("vieneu serve exited before it answered");
      if (await healthy()) return;
      await Bun.sleep(300);
    }
    child.kill();
    throw new Error("vieneu serve did not answer in time");
  })().catch((err) => {
    starting = null;
    throw err;
  });
  return starting;
}

/** Writes the WAV of `text` to `dest`. */
export async function vieneuRun(text: string, dest: string): Promise<void> {
  await ensureRunning();
  const res = await fetch(`${base()}/v1/audio/speech`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ input: text, voice: voice(), response_format: "wav" }),
    signal: AbortSignal.timeout(SYNTH_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`vieneu failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  await Bun.write(dest, res);
}

/** Stops the server this process started (never one a person runs). */
export const stopVieneu = (): void => {
  proc?.kill();
};

process.on("exit", stopVieneu);
