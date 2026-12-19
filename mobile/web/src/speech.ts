import { appBridge, type AppBridge } from "./appBridge.ts";
import { SERVER_VOICE, serverVoiceReady, speakServer, stopServer } from "./serverVoice.ts";
import { chunks } from "./speechText.ts";

// The device's own voice, so the steward costs the server nothing. A browser reads with speechSynthesis; an Android WebView
// has none, so the app (android/.../Speech.java) offers the phone's TextToSpeech over its message channel (appBridge.ts).
// Where neither exists the callers hide their speaker button instead of showing one that does nothing.

// What the app said about its engine and voices, asked once; "pending" counts as able until it says otherwise.
let appState = "pending";
let appVoices: VoiceChoice[] = [];
let probedFor: AppBridge | null = null;
function probeApp(app: AppBridge): void {
  if (probedFor === app) return;
  probedFor = app;
  appState = "pending";
  appVoices = [];
  app.onEvent((e) => {
    if (e.event !== "speech") return;
    const id = String(e.id ?? "");
    const done = ends.get(id);
    ends.delete(id);
    done?.();
  });
  app.call<string>("speech.state").then(
    async (state) => {
      appState = state;
      if (state === "ready") appVoices = JSON.parse(await app.call<string>("speech.voices", language())) as VoiceChoice[];
    },
    () => void (appState = "unavailable"),
  );
}
const nativeVoice = (): AppBridge | null => {
  const app = appBridge();
  if (!app) return null;
  probeApp(app);
  return appState === "unavailable" ? null : app;
};
// Typed here, not from the DOM lib, because the server's type check reads this file through its tests.
interface Voice { name: string; lang: string; localService?: boolean }
interface Utterance { lang: string; rate?: number; voice?: Voice | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null }
interface Synth { speak: (u: Utterance) => void; cancel: () => void; getVoices: () => Voice[] }
const env = globalThis as unknown as { speechSynthesis?: Synth; SpeechSynthesisUtterance?: new (text: string) => Utterance; navigator?: { language?: string } };
const browserVoice = (): boolean => env.speechSynthesis !== undefined && env.SpeechSynthesisUtterance !== undefined;
const language = (): string => env.navigator?.language || "en-US";

/** Where the chosen voice is kept (the picker in StewardTalk writes it); empty means the best one the device has. */
export const VOICE_KEY = "steward-voice-name";
const stored = (): string => {
  try {
    return localStorage.getItem(VOICE_KEY) ?? "";
  } catch {
    return "";
  }
};
/** The device voice the user picked; the host's voice is not one of the device's, so it reads as "the best one". */
const chosen = (): string => (stored() === SERVER_VOICE ? "" : stored());
/** The host's natural voice reads unless the user picked a device voice, or the host has none. */
const useServer = (): boolean => serverVoiceReady() && (stored() === "" || stored() === SERVER_VOICE);

/** Where the reading speed is kept (a multiple of normal); the faster default suits a report heard while doing something else. */
export const RATE_KEY = "steward-rate";
export const RATES = ["1", "1.15", "1.3", "1.5", "1.75", "2"] as const;
export const DEFAULT_RATE = "1.3";
const rate = (): number => {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(RATE_KEY);
  } catch {}
  return (RATES as readonly string[]).includes(raw ?? "") ? Number(raw) : Number(DEFAULT_RATE);
};

export interface VoiceChoice { name: string; label: string }
const languageOf = (tag: string): string => tag.toLowerCase().split(/[-_]/)[0] ?? "";
// A browser's default voice is often its plainest; the ones named like these are the neural or network ones.
const NATURAL = /natural|neural|online|enhanced|premium|wavenet/i;
const sameLanguage = (): Voice[] => (env.speechSynthesis?.getVoices() ?? []).filter((v) => languageOf(v.lang) === languageOf(language()));
const bestBrowserVoice = (): Voice | null => sameLanguage().find((v) => NATURAL.test(v.name)) ?? sameLanguage().find((v) => v.name.startsWith("Google")) ?? null;

/** The voices to choose from, best first; the app lists its own, a browser its natural-sounding ones first. */
export function voiceChoices(): VoiceChoice[] {
  const host = serverVoiceReady() ? [{ name: SERVER_VOICE, label: "Natural voice (from the host)" }] : [];
  return [...host, ...deviceChoices()];
}

function deviceChoices(): VoiceChoice[] {
  if (!browserVoice()) {
    return nativeVoice() ? appVoices : [];
  }
  const voices = sameLanguage().map((v) => ({ name: v.name, label: `${v.name}${v.localService === false ? " \u00b7 online" : ""}` }));
  return [...voices.filter((v) => NATURAL.test(v.name)), ...voices.filter((v) => !NATURAL.test(v.name))];
}

/** Sets a browser utterance's voice: the chosen one if it is still installed, else the best natural-sounding one. */
function pickBrowserVoice(u: Utterance): void {
  const voice = sameLanguage().find((v) => v.name === chosen()) ?? bestBrowserVoice();
  if (voice) u.voice = voice;
}

export const canSpeak = (): boolean => browserVoice() || nativeVoice() !== null || serverVoiceReady();

// The app tells the page when each utterance ends or is cut; a listener per utterance id runs once.
const ends = new Map<string, () => void>();
let counter = 0;
function nativeSay(text: string, append: boolean, onEnd?: () => void): void {
  const app = nativeVoice();
  if (!app) return;
  app.send("speech.rate", rate());
  // The phone's voice takes a bounded length per call; a long message is queued in pieces, and only the last one reports the end.
  const pieces = chunks(text);
  pieces.forEach((piece, i) => {
    const id = `s${++counter}`;
    if (onEnd && i === pieces.length - 1) ends.set(id, onEnd);
    app.send("speech.speak", piece, language(), append || i > 0, id, chosen());
  });
}

/** Reads `text` aloud, replacing what is being read; `onEnd` runs when it finishes or is cut. */
export function say(text: string, onEnd?: () => void): void {
  if (useServer()) {
    stopDevice();
    return speakServer(text, { append: false, rate: rate(), onEnd, device: (t, done) => deviceSayNext(t, () => {}, done) });
  }
  stopServer();
  deviceSay(text, onEnd);
}

function deviceSay(text: string, onEnd?: () => void): void {
  if (!browserVoice()) return nativeSay(text, false, onEnd);
  env.speechSynthesis!.cancel();
  const u = new env.SpeechSynthesisUtterance!(text);
  u.lang = language();
  pickBrowserVoice(u);
  u.rate = rate();
  u.onend = u.onerror = () => onEnd?.();
  env.speechSynthesis!.speak(u);
}

/**
 * Reads `text` after whatever is being read, without cutting it off. `onBlocked` runs when the browser refuses because the page
 * has had no tap since it loaded (Chrome's rule for speech that nobody asked for just now); the app has no such rule. `onEnd` runs
 * when this one finishes or is cut.
 */
export function sayNext(text: string, onBlocked: () => void, onEnd?: () => void): void {
  if (useServer()) {
    return speakServer(text, { append: true, rate: rate(), onEnd, device: (t, done, blocked) => deviceSayNext(t, blocked ? onBlocked : () => {}, done) });
  }
  deviceSayNext(text, onBlocked, onEnd);
}

function deviceSayNext(text: string, onBlocked: () => void, onEnd?: () => void): void {
  if (!browserVoice()) return nativeSay(text, true, onEnd);
  const u = new env.SpeechSynthesisUtterance!(text);
  u.lang = language();
  pickBrowserVoice(u);
  u.rate = rate();
  u.onend = () => onEnd?.();
  u.onerror = (e) => { if (e.error === "not-allowed") onBlocked(); onEnd?.(); };
  env.speechSynthesis!.speak(u);
}

export function stopSpeaking(): void {
  stopServer();
  stopDevice();
}

function stopDevice(): void {
  if (browserVoice()) env.speechSynthesis!.cancel();
  else nativeVoice()?.send("speech.stop");
}
