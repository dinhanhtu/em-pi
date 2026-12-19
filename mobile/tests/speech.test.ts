import { afterEach, expect, test } from "bun:test";
import { RATE_KEY, VOICE_KEY, canSpeak, say, stopSpeaking, voiceChoices } from "../web/src/speech.ts";
import { fakeApp, settle } from "./app-port.ts";

// An Android WebView: no speechSynthesis, the app's message port instead, and its "speech" events pushed over it.
type G = { EmPiApp?: unknown; localStorage?: unknown };
const g = globalThis as G;
afterEach(() => { delete g.EmPiApp; delete g.localStorage; });

const VOICES = JSON.stringify([{ name: "en-us-x-a", label: "English (US) \u00b7 high" }, { name: "en-us-x-b", label: "English (US) \u00b7 normal" }]);

async function app(state: string) {
  const fake = fakeApp({ "speech.state": () => state, "speech.voices": () => VOICES });
  g.EmPiApp = fake.env.EmPiApp;
  canSpeak(); // the first look asks the app about its engine
  await settle();
  return fake;
}
const ops = (fake: { sent: { op: string; args: unknown[] }[] }, op: string) => fake.sent.filter((m) => m.op === op);

test("the app's voice stands in where the WebView has none, and a phone with no engine shows no speaker", async () => {
  expect(canSpeak()).toBe(false);
  await app("pending");
  expect(canSpeak()).toBe(true);
  await app("unavailable");
  expect(canSpeak()).toBe(false);
});

test("say hands the text to the app and runs onEnd once when the app reports that utterance", async () => {
  const fake = await app("ready");
  let ended = 0;
  say("hello", () => ended++);
  const [text, , append, id, voice] = ops(fake, "speech.speak")[0]!.args as [string, string, boolean, string, string];
  expect([text, append, voice]).toEqual(["hello", false, ""]);
  fake.push({ event: "speech", type: "done", id: "other" });
  expect(ended).toBe(0);
  fake.push({ event: "speech", type: "done", id });
  fake.push({ event: "speech", type: "done", id });
  expect(ended).toBe(1);
  stopSpeaking();
  expect(fake.sent.at(-1)!.op).toBe("speech.stop");
});

test("the voice picked in Settings goes to the app, and the app's own list is offered", async () => {
  const fake = await app("ready");
  g.localStorage = { getItem: (k: string) => (k === VOICE_KEY ? "en-us-x-b" : null) };
  say("hi");
  expect(ops(fake, "speech.speak")[0]!.args[4]).toBe("en-us-x-b");
  expect(voiceChoices().map((v) => v.name)).toEqual(["en-us-x-a", "en-us-x-b"]);
});

test("the app is told the reading speed before each utterance: the faster default, or the one chosen", async () => {
  const fake = await app("ready");
  say("one");
  g.localStorage = { getItem: (k: string) => (k === RATE_KEY ? "1.75" : null) };
  say("two");
  g.localStorage = { getItem: () => "9" }; // a value no longer offered falls back to the default
  say("three");
  expect(ops(fake, "speech.rate").map((m) => m.args[0])).toEqual([1.3, 1.75, 1.3]);
});
