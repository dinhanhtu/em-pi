process.env.EM_PI_USAGE = "0";
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleTranslate } from "../translate-routes.ts";
import { __clearTranslateCache, loadPrefs, savePrefs, translateMessages } from "../translate.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-translate-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const TOKEN = "test-tok";

const req = (method: string, path: string, auth: string | null = `Bearer ${TOKEN}`, body?: unknown) =>
  new Request(`http://x:4790${path}`, { method, headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: body !== undefined ? JSON.stringify(body) : undefined });
const url = (path: string) => new URL(`http://x:4790${path}`);

let n = 0;
const file = () => join(tmp, `translate-${n++}.json`);
beforeEach(() => __clearTranslateCache());

describe("the prefs file", () => {
  test("a missing file means English everywhere", () => {
    expect(loadPrefs({ file: file() })).toEqual({ vi: [], words: {} });
  });
  test("switching a project on and off round-trips, and words ride along", () => {
    const f = file();
    const on = savePrefs("voice-os", true, ["pane", "commit"], { file: f });
    expect(on.vi).toEqual(["voice-os"]);
    expect(loadPrefs({ file: f })).toEqual(on);
    const off = savePrefs("voice-os", false, undefined, { file: f });
    expect(off.vi).toEqual([]);
    expect(off.words["voice-os"]).toEqual(["pane", "commit"]); // the glossary survives the switch off
    savePrefs("koufu", true, ["  ", "stall", "stall"], { file: f });
    expect(loadPrefs({ file: f }).words["koufu"]).toEqual(["stall"]);
  });
});

describe("the prompt", () => {
  test("asks for Vietnamese, keeps code verbatim, and names the project's special words", () => {
    const m = translateMessages("The pane is idle on main", ["stall", "KEA"]);
    expect(m[0]!.content).toContain("Vietnamese");
    expect(m[0]!.content).toContain("Keep these words exactly as written: stall, KEA.");
    expect(m[1]).toEqual({ role: "user", content: "The pane is idle on main" });
    expect(translateMessages("x", []).find((r) => r.role === "system")!.content).not.toContain("Keep these words");
  });
});

describe("POST /api/translate", () => {
  const ok = (out: string, calls: { n: number }): typeof fetch =>
    ((async () => {
      calls.n++;
      return Response.json({ content: out });
    }) as unknown as typeof fetch);

  test("answers with the translation and caches the same reply", async () => {
    const calls = { n: 0 };
    const deps = { fetchFn: ok("Pane đang rảnh", calls), file: file() };
    const r = await handleTranslate(req("POST", "/api/translate", `Bearer ${TOKEN}`, { text: "The pane is idle", project: "em-pi" }), url("/api/translate"), TOKEN, deps);
    expect(await r!.json()).toEqual({ ok: true, vi: "Pane đang rảnh" });
    const again = await handleTranslate(req("POST", "/api/translate", `Bearer ${TOKEN}`, { text: "The pane is idle", project: "em-pi" }), url("/api/translate"), TOKEN, deps);
    expect((await again!.json() as { vi?: string }).vi).toBe("Pane đang rảnh");
    expect(calls.n).toBe(1); // the poll re-rendering the card must not re-bill the helper
  });
  test("a helper that is down or empty keeps the card English with a 502, never a crash", async () => {
    const down = { fetchFn: ((async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch), file: file() };
    const r = await handleTranslate(req("POST", "/api/translate", `Bearer ${TOKEN}`, { text: "hello", project: "em-pi" }), url("/api/translate"), TOKEN, down);
    expect(r!.status).toBe(502);
    expect(((await r!.json()) as { error: string }).error).toContain("not running");
    const empty = { fetchFn: ok("", { n: 0 }), file: file() };
    const e = await handleTranslate(req("POST", "/api/translate", `Bearer ${TOKEN}`, { text: "hello", project: "em-pi" }), url("/api/translate"), TOKEN, empty);
    expect(e!.status).toBe(502);
  });
  test("empty text is refused and strangers get 401", async () => {
    const deps = { fetchFn: ok("x", { n: 0 }), file: file() };
    const bad = await handleTranslate(req("POST", "/api/translate", `Bearer ${TOKEN}`, { text: "   ", project: "em-pi" }), url("/api/translate"), TOKEN, deps);
    expect(bad!.status).toBe(400);
    const anon = await handleTranslate(req("POST", "/api/translate", null, { text: "hi", project: "em-pi" }), url("/api/translate"), TOKEN, deps);
    expect(anon!.status).toBe(401);
  });
});

describe("the settings routes", () => {
  test("GET answers the file, POST switches a project, both need the token", async () => {
    const f = file();
    const deps = { file: f };
    const g = await handleTranslate(req("GET", "/api/translate/settings"), url("/api/translate/settings"), TOKEN, deps);
    expect(await g!.json()).toEqual({ ok: true, vi: [], words: {} });
    const p = await handleTranslate(req("POST", "/api/translate/settings", `Bearer ${TOKEN}`, { project: "phisio", on: true, words: ["DTW"] }), url("/api/translate/settings"), TOKEN, deps);
    expect(await p!.json()).toEqual({ ok: true, vi: ["phisio"], words: { phisio: ["DTW"] } });
    const anon = await handleTranslate(req("POST", "/api/translate/settings", null, { project: "phisio", on: false }), url("/api/translate/settings"), TOKEN, deps);
    expect(anon!.status).toBe(401);
    const junk = await handleTranslate(req("POST", "/api/translate/settings", `Bearer ${TOKEN}`, { project: "../x", on: true }), url("/api/translate/settings"), TOKEN, deps);
    expect(junk!.status).toBe(400);
    const noOn = await handleTranslate(req("POST", "/api/translate/settings", `Bearer ${TOKEN}`, { project: "phisio" }), url("/api/translate/settings"), TOKEN, deps);
    expect(noOn!.status).toBe(400);
  });
  test("other paths fall through the chain", async () => {
    expect(await handleTranslate(req("GET", "/api/translate", `Bearer ${TOKEN}`), url("/api/translate"), TOKEN, { file: file() })).toBeNull();
  });
});
