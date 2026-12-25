import { pieces } from "./speechText.ts";

// The natural voice the host makes (Piper for English, VieNeu for Vietnamese, see mobile/tts.ts): the page asks for one short piece of text at a time, plays each
// as it arrives, and fetches the next while one plays. Anything that goes wrong (no host voice, a slow or failed request, a
// browser that will not play sound unasked) hands that piece to the device's own voice, so nothing is left unread.
// Typed with local interfaces, not the DOM lib, because the server's type check reads this file through its tests.

/** The voice's name in the picker and in what is stored. */
export const SERVER_VOICE = "server:piper";

interface Clip {
  playbackRate: number;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play: () => Promise<void>;
  pause: () => void;
}
const env = globalThis as unknown as { Audio?: new (src: string) => Clip; location?: unknown };

let available = false;
let probed: Promise<boolean> | null = null;
let failedAt = 0;
const RETRY_AFTER_MS = 30_000; // after a failed request the device voice is used for this long, so one bad moment is not repeated per sentence

/** Asks the host whether it has a voice; once per page. */
export function probeServerVoice(): Promise<boolean> {
  if (probed) return probed;
  probed = env.Audio === undefined || env.location === undefined
    ? Promise.resolve(false)
    : fetch("/api/tts").then((r) => r.json() as Promise<{ available?: boolean }>).then((j) => (available = j.available === true)).catch(() => false);
  return probed;
}
export const serverVoiceReady = (): boolean => available && Date.now() - failedAt > RETRY_AFTER_MS;
void probeServerVoice();

let session = 0; // bumped by every stop or replacing reading; work that finds it changed stops quietly
let current: { clip: Clip; cut: () => void } | null = null; // `cut` lets the chain move on: a paused clip never ends by itself
let chain: Promise<void> = Promise.resolve();
const live = new Set<() => void>(); // the end callbacks of readings not yet finished

async function fetchClip(text: string): Promise<string | null> {
  try {
    const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    if (r.status === 501) return null; // no host voice for this piece's language: the device reads it, and the host stays in use
    if (!r.ok) throw new Error(String(r.status));
    return URL.createObjectURL(await r.blob());
  } catch {
    failedAt = Date.now();
    return null;
  }
}

type Played = "done" | "blocked" | "failed";
function play(url: string, rate: number): Promise<Played> {
  return new Promise((resolve) => {
    const clip = new env.Audio!(url);
    clip.playbackRate = rate;
    const end = (how: Played) => {
      if (current?.clip === clip) current = null;
      URL.revokeObjectURL(url);
      resolve(how);
    };
    current = { clip, cut: () => end("failed") };
    clip.onended = () => end("done");
    clip.onerror = () => end("failed");
    clip.play().catch((e: { name?: string }) => end(e?.name === "NotAllowedError" ? "blocked" : "failed"));
  });
}

export interface ServerSay {
  append: boolean;
  rate: number;
  onEnd?: () => void;
  /** Reads one piece with the device's voice; `done` runs when it ends. `blocked` says the browser refused sound unasked. */
  device: (text: string, done: () => void, blocked: boolean) => void;
}

/** Reads `text` in the host's voice, after what is playing when `append`, else in place of it. */
export function speakServer(text: string, o: ServerSay): void {
  if (!o.append) stopServer();
  const mine = session;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    live.delete(finish);
    o.onEnd?.();
  };
  live.add(finish);
  const parts = pieces(text);
  const fetches = new Map<number, Promise<string | null>>();
  const get = (i: number) => (i < parts.length ? fetches.get(i) ?? fetches.set(i, serverVoiceReady() ? fetchClip(parts[i]!) : Promise.resolve(null)).get(i)! : null);
  get(0); // the first piece is made while an earlier reading is still playing
  chain = chain.then(async () => {
    let blocked = false;
    for (let i = 0; i < parts.length && session === mine; i++) {
      const url = await get(i);
      get(i + 1);
      if (session !== mine) return;
      const how: Played = url && !blocked ? await play(url, o.rate) : "failed";
      if (session !== mine) return;
      if (how === "blocked") blocked = true;
      if (how !== "done") await new Promise<void>((done) => o.device(parts[i]!, done, blocked));
    }
    finish();
  });
}

/** Cuts whatever the host's voice is saying, and tells each reading it ended. */
export function stopServer(): void {
  session++;
  current?.clip.pause();
  current?.cut();
  for (const finish of [...live]) finish();
}
