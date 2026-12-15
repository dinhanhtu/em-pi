import { afterEach, expect, test } from "bun:test";
import { canSpeak, say, stopSpeaking } from "../web/src/speech.ts";

// An Android WebView: no speechSynthesis, the app's EmPiSpeech instead, and its "empi-speech" events on the window.
type G = { EmPiSpeech?: unknown; addEventListener?: unknown };
const g = globalThis as G;
let fire: (id: string) => void = () => {};
afterEach(() => { delete g.EmPiSpeech; delete g.addEventListener; });

function app(state: string) {
  const calls: unknown[][] = [];
  g.EmPiSpeech = { state: () => state, speak: (...a: unknown[]) => calls.push(a), stop: () => calls.push(["stop"]) };
  g.addEventListener = (_t: string, fn: (e: { detail: { id: string } }) => void) => { fire = (id) => fn({ detail: { id } }); };
  return calls;
}

test("the app's voice stands in where the WebView has none, and a phone with no engine shows no speaker", () => {
  expect(canSpeak()).toBe(false);
  app("pending");
  expect(canSpeak()).toBe(true);
  app("unavailable");
  expect(canSpeak()).toBe(false);
});

test("say hands the text to the app and runs onEnd once when the app reports that utterance", () => {
  const calls = app("ready");
  let ended = 0;
  say("hello", () => ended++);
  const [text, , append, id] = calls[0] as [string, string, boolean, string];
  expect([text, append]).toEqual(["hello", false]);
  fire("other");
  expect(ended).toBe(0);
  fire(id);
  fire(id);
  expect(ended).toBe(1);
  stopSpeaking();
  expect(calls[1]).toEqual(["stop"]);
});
