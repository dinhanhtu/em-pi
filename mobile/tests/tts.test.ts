import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleTts } from "../tts-routes.ts";
import { stopVieneu } from "../tts-vieneu.ts";

// A stand-in for piper: it logs each run and writes the text it was given to the output file, so a clip is traceable to its text.
const dir = mkdtempSync(join(tmpdir(), "tts-test-"));
const runs = join(dir, "runs.log");
const starts = join(dir, "starts.log");
const saved = { ...process.env };
beforeAll(() => {
  writeFileSync(join(dir, "voice.onnx"), "x");
  const fake = join(dir, "piper");
  writeFileSync(fake, `#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = "-f" ] && out="$2"; shift; done\ncat > "$out"\necho run >> ${runs}\n`);
  chmodSync(fake, 0o755);
  appendFileSync(runs, "");
  // A stand-in for `vieneu serve --port N`: logs each start, answers /health, and speaks "<voice>:<text>" as the WAV.
  const stub = join(dir, "stub.ts");
  writeFileSync(stub, `Bun.serve({ hostname: "127.0.0.1", port: Number(process.argv[2]), async fetch(req) {
  if (new URL(req.url).pathname === "/health") return new Response("ok");
  const b = await req.json();
  return new Response(b.voice + ":" + b.input);
} });`);
  const vieneu = join(dir, "vieneu");
  writeFileSync(vieneu, `#!/bin/sh\necho start >> ${starts}\nexec ${process.execPath} ${stub} "$5"\n`);
  chmodSync(vieneu, 0o755);
  Object.assign(process.env, { EM_PI_PIPER: fake, EM_PI_TTS_MODEL: join(dir, "voice.onnx"), EM_PI_TTS_CACHE: join(dir, "cache"), EM_PI_VIENEU: vieneu, EM_PI_VIENEU_PORT: String(19000 + (process.pid % 900)) });
});
afterAll(() => {
  stopVieneu();
  process.env = saved;
  rmSync(dir, { recursive: true, force: true });
});

const call = (method: string, body?: unknown, auth = true) =>
  handleTts(
    new Request("http://x/api/tts", { method, headers: { ...(auth ? { authorization: "Bearer t" } : {}), "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }),
    new URL("http://x/api/tts"),
    "t",
  );

test("it needs the token", async () => expect((await call("POST", { text: "hi" }, false))!.status).toBe(401));

test("GET says the host can speak", async () => expect(await (await call("GET"))!.json()).toEqual({ ok: true, available: true }));

test("a clip is made once per text and served as audio", async () => {
  const a = await call("POST", { text: "Both repos are pushed." });
  expect(a!.headers.get("content-type")).toBe("audio/wav");
  expect(await a!.text()).toBe("Both repos are pushed.");
  await call("POST", { text: "Both repos are pushed." });
  await call("POST", { text: "Another sentence." });
  expect(readFileSync(runs, "utf8").trim().split("\n").length).toBe(2);
});

test("two askers of one new text share a single run", async () => {
  const before = readFileSync(runs, "utf8").split("\n").length;
  await Promise.all([call("POST", { text: "Shared text." }), call("POST", { text: "Shared text." })]);
  expect(readFileSync(runs, "utf8").split("\n").length - before).toBe(1);
});

test("empty and over-long text are refused", async () => {
  expect((await call("POST", { text: "  " }))!.status).toBe(400);
  expect((await call("POST", { text: "x".repeat(601) }))!.status).toBe(400);
});

test("Vietnamese goes to VieNeu, started once, and English still to Piper", async () => {
  const vi = await call("POST", { text: "Hai kho mã đã được đẩy." });
  expect(await vi!.text()).toBe("hai_dang:Hai kho mã đã được đẩy.");
  await call("POST", { text: "Tôi đang chờ bạn." });
  expect(readFileSync(starts, "utf8").trim().split("\n").length).toBe(1);
  expect(await (await call("POST", { text: "Still English." }))!.text()).toBe("Still English.");
});

test("French accents alone do not make a text Vietnamese", async () => {
  expect(await (await call("POST", { text: "Café déjà vu, où est l'été." }))!.text()).toBe("Café déjà vu, où est l'été.");
});

test("a host with only the English voice reads Vietnamese with 501 and keeps English", async () => {
  process.env.EM_PI_VIENEU = join(dir, "missing-vieneu");
  expect((await call("POST", { text: "Xin chào, đây là thử nghiệm." }))!.status).toBe(501);
  expect((await call("POST", { text: "Plain English." }))!.status).toBe(200);
  process.env.EM_PI_VIENEU = join(dir, "vieneu");
});

test("a host without any voice says so and refuses to speak", async () => {
  process.env.EM_PI_TTS_MODEL = join(dir, "missing.onnx");
  process.env.EM_PI_VIENEU = join(dir, "missing-vieneu");
  expect(await (await call("GET"))!.json()).toEqual({ ok: true, available: false });
  expect((await call("POST", { text: "hi" }))!.status).toBe(503);
  process.env.EM_PI_TTS_MODEL = join(dir, "voice.onnx");
  process.env.EM_PI_VIENEU = join(dir, "vieneu");
});
