import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_SECONDS, cleanTranscript, transcribe, wavSeconds, type Run } from "../transcribe.ts";
import { encodeWav } from "../web/src/wav.ts";

const dir = mkdtempSync(join(tmpdir(), "em-pi-voice-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const model = join(dir, "model.bin");
writeFileSync(model, "x");
const env = { EM_PI_WHISPER_MODEL: model, EM_PI_WHISPER_BIN: "/fake/whisper-cli" };
const wav = async (seconds: number, rate = 16000) => new Uint8Array(await encodeWav(new Float32Array(seconds * rate), rate).arrayBuffer());

test("only 16 kHz mono 16-bit WAV is accepted, and its length is read from the data chunk", async () => {
  expect(wavSeconds(await wav(3))).toBe(3);
  expect(wavSeconds(await wav(1, 44100))).toBeNull();
  expect(wavSeconds(new TextEncoder().encode("RIFF....WAVEjunk not a wav file at all, not even close to one"))).toBeNull();
  const stereo = await wav(1);
  new DataView(stereo.buffer).setUint16(22, 2, true);
  expect(wavSeconds(stereo)).toBeNull();
  const lying = await wav(1);
  new DataView(lying.buffer).setUint32(40, 0x7fffffff, true); // a data size that claims more than was sent
  expect(wavSeconds(lying)).toBe(1);
});

test("samples outside -1..1 clip instead of wrapping", async () => {
  const b = new DataView(await encodeWav(new Float32Array([2, -2, 0.5]), 16000).arrayBuffer());
  expect([b.getInt16(44, true), b.getInt16(46, true), b.getInt16(48, true)]).toEqual([32767, -32768, 16384]);
});

test("silence and noise markers are dropped from the transcript, spoken words kept", () => {
  expect(cleanTranscript(" [BLANK_AUDIO]\n")).toBe("");
  expect(cleanTranscript("(music) run the tests [ Silence ]\n and  commit")).toBe("run the tests and commit");
  expect(cleanTranscript("call it (maybe, later) ok")).toBe("call it (maybe, later) ok");
});

test("a clip is refused when it is not a WAV, too long, or the machine has no model", async () => {
  expect(await transcribe(new Uint8Array(100), env)).toMatchObject({ ok: false, status: 415 });
  expect(await transcribe(await wav(MAX_SECONDS + 1), env)).toMatchObject({ ok: false, status: 413 });
  const r = await transcribe(await wav(1), { ...env, EM_PI_WHISPER_MODEL: join(dir, "missing.bin") });
  expect(r).toMatchObject({ ok: false, status: 501 });
});

test("the clip goes to whisper as a file that is gone afterwards, and the cleaned words come back", async () => {
  let file = "";
  let args: string[] = [];
  const run: Run = async (cmd) => {
    args = cmd;
    file = cmd[cmd.indexOf("-f") + 1]!;
    expect(existsSync(file)).toBe(true);
    return { code: 0, stdout: " [BLANK_AUDIO] add a dark mode toggle\n", stderr: "" };
  };
  expect(await transcribe(await wav(2), env, run)).toEqual({ ok: true, text: "add a dark mode toggle" });
  expect(args.slice(0, 3)).toEqual(["/fake/whisper-cli", "-m", model]);
  expect(args[args.indexOf("-l") + 1]).toBe("en");
  expect(existsSync(file)).toBe(false);
});

test("a whisper failure is reported with its last line, and does not block the next clip", async () => {
  const bad: Run = async () => ({ code: 1, stdout: "", stderr: "load\nfailed to load model\n" });
  expect(await transcribe(await wav(1), env, bad)).toEqual({ ok: false, error: "whisper failed: failed to load model", status: 502 });
  const good: Run = async () => ({ code: 0, stdout: "hello", stderr: "" });
  expect(await transcribe(await wav(1), env, good)).toEqual({ ok: true, text: "hello" });
});

test("a second clip while one is being transcribed is refused", async () => {
  let release!: () => void;
  let started!: () => void;
  const running = new Promise<void>((r) => (started = r));
  const slow: Run = () => new Promise((done) => { release = () => done({ code: 0, stdout: "first", stderr: "" }); started(); });
  const first = transcribe(await wav(1), env, slow);
  await running;
  expect(await transcribe(await wav(1), env, slow)).toMatchObject({ ok: false, status: 429 });
  release();
  expect(await first).toEqual({ ok: true, text: "first" });
});
