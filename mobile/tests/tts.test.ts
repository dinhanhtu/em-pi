import { afterAll, beforeAll, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleTts } from "../tts-routes.ts";

// A stand-in for piper: it logs each run and writes the text it was given to the output file, so a clip is traceable to its text.
const dir = mkdtempSync(join(tmpdir(), "tts-test-"));
const runs = join(dir, "runs.log");
const saved = { ...process.env };
beforeAll(() => {
  writeFileSync(join(dir, "voice.onnx"), "x");
  const fake = join(dir, "piper");
  writeFileSync(fake, `#!/bin/sh\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = "-f" ] && out="$2"; shift; done\ncat > "$out"\necho run >> ${runs}\n`);
  chmodSync(fake, 0o755);
  appendFileSync(runs, "");
  Object.assign(process.env, { EM_PI_PIPER: fake, EM_PI_TTS_MODEL: join(dir, "voice.onnx"), EM_PI_TTS_CACHE: join(dir, "cache") });
});
afterAll(() => {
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

test("a host without the voice says so and refuses to speak", async () => {
  process.env.EM_PI_TTS_MODEL = join(dir, "missing.onnx");
  expect(await (await call("GET"))!.json()).toEqual({ ok: true, available: false });
  expect((await call("POST", { text: "hi" }))!.status).toBe(503);
  process.env.EM_PI_TTS_MODEL = join(dir, "voice.onnx");
});
