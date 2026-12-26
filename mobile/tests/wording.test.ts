process.env.EM_PI_USAGE = "0";
(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
import { afterAll, describe, expect, test } from "bun:test";
import { handleWording } from "../wording-routes.ts";
import { rewriteDraft, type Run } from "../wording.ts";
import { canUndo, rewordDraft } from "../web/src/wordingLogic.ts";

const TOKEN = "test-tok";
const req = (body: unknown, auth: string | null = `Bearer ${TOKEN}`) =>
  new Request("http://x:4790/api/wording", { method: "POST", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: JSON.stringify(body) });
const url = new URL("http://x:4790/api/wording");
const ok = (out: string): Run => async () => ({ out, err: "", code: 0 });

describe("rewriteDraft", () => {
  test("hands the trimmed draft to the command with the tone and returns its words", async () => {
    const seen: { args?: string[]; input?: string } = {};
    const run: Run = async (_b, args, input) => (Object.assign(seen, { args, input }), { out: "Please fix the login bug.\n", err: "", code: 0 });
    expect(await rewriteDraft("  pls fix login bug ", "concise", run)).toEqual({ text: "Please fix the login bug.", status: 200 });
    expect(seen).toEqual({ args: ["--rewrite", "--tone", "concise"], input: "pls fix login bug" });
  });
  test("an empty draft or an unknown tone never reaches the command", async () => {
    let calls = 0;
    const run: Run = async () => (calls++, { out: "x", err: "", code: 0 });
    expect((await rewriteDraft("   ", "neutral", run)).status).toBe(400);
    expect((await rewriteDraft("hi", "rude; id", run)).status).toBe(400);
    expect(calls).toBe(0);
  });
  test("a missing command, a dead helper, a timeout and an empty answer each say what is wrong", async () => {
    expect((await rewriteDraft("hi", "neutral", async () => ({ out: "", err: "", code: "ENOENT" }))).error).toContain("not installed");
    expect((await rewriteDraft("hi", "neutral", async () => ({ out: "", err: "wording: connect ECONNREFUSED\nstack", code: 1 }))).error).toBe("wording: connect ECONNREFUSED");
    expect((await rewriteDraft("hi", "neutral", async () => ({ out: "", err: "", code: "timeout" }))).error).toContain("too long");
    expect((await rewriteDraft("hi", "neutral", ok("  \n"))).status).toBe(502);
  });
});

describe("POST /api/wording", () => {
  test("needs the token, and answers the reworded text", async () => {
    expect((await handleWording(req({ text: "hi" }, null), url, TOKEN, ok("Hello.")))?.status).toBe(401);
    const r = await handleWording(req({ text: "hi" }), url, TOKEN, ok("Hello."));
    expect(await r?.json()).toEqual({ ok: true, text: "Hello." });
  });
  test("a bad body is 400, a failing helper is 502 with its reason, other routes pass through", async () => {
    expect((await handleWording(req({ text: 3 }), url, TOKEN, ok("x")))?.status).toBe(400);
    const dead = await handleWording(req({ text: "hi" }), url, TOKEN, async () => ({ out: "", err: "helper is down", code: 1 }));
    expect([dead?.status, (await dead?.json() as { error: string }).error]).toEqual([502, "helper is down"]);
    expect(await handleWording(new Request("http://x:4790/api/other", { method: "POST" }), new URL("http://x:4790/api/other"), TOKEN, ok("x"))).toBeNull();
  });
});

describe("undo", () => {
  test("is offered only while the box holds exactly the rewrite", () => {
    const done = { before: "pls fix", after: "Please fix." };
    expect(canUndo("Please fix.", done)).toBe(true);
    expect(canUndo("Please fix. Now", done)).toBe(false);
    expect(canUndo("Please fix.", null)).toBe(false);
  });
});

describe("rewordDraft", () => {
  const realFetch = globalThis.fetch;
  afterAll(() => { globalThis.fetch = realFetch; });
  test("posts the draft with the chosen tone and gives back the rewrite", async () => {
    let sent: unknown = null;
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
      sent = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ ok: true, text: "Hello." }), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    expect(await rewordDraft("hi", "friendly")).toBe("Hello.");
    expect(sent).toEqual({ text: "hi", tone: "friendly" });
  });
  test("the server's reason is thrown for the box to show", async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: false, error: "The wording helper took too long." }), { status: 502, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
    await expect(rewordDraft("hi", "neutral")).rejects.toThrow("took too long");
  });
});
