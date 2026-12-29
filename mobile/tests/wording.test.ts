import { describe, expect, test } from "bun:test";
import { handleWording } from "../wording-routes.ts";
import { checkDraft, rewriteDraft, type Run } from "../wording.ts";
import type { Post } from "../web/src/types/post.ts";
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
  test("posts the draft with the chosen tone and gives back the rewrite", async () => {
    const sent: unknown[] = [];
    const post = (async (url: string, data: unknown) => { sent.push({ url, data }); return { ok: true, text: "Hello." }; }) as unknown as Post;
    expect(await rewordDraft(post, "hi", "friendly")).toBe("Hello.");
    expect(sent).toEqual([{ url: "/api/wording", data: { text: "hi", tone: "friendly" } }]);
  });
  test("the server's reason is thrown for the box to show", async () => {
    const post = (async () => { throw new Error("The wording helper took too long."); }) as unknown as Post;
    await expect(rewordDraft(post, "hi", "neutral")).rejects.toThrow("took too long");
  });
  test("an empty rewrite is an error, not a blank draft", async () => {
    const post = (async () => ({ ok: true })) as unknown as Post;
    await expect(rewordDraft(post, "hi", "neutral")).rejects.toThrow("returned nothing");
  });
});

describe("checkDraft", () => {
  const found = (issues: unknown[]): Run => async () => ({ out: JSON.stringify({ mode: "check", issues }), err: "", code: 0 });
  test("asks the command for JSON on the trimmed draft and keeps each issue's words, reason and kind", async () => {
    const seen: { args?: string[]; input?: string } = {};
    const run: Run = async (_b, args, input) => (Object.assign(seen, { args, input }), { out: JSON.stringify({ issues: [{ start: 8, end: 11, original: "teh", suggestion: "the", reason: "Spelling", severity: "spelling" }] }), err: "", code: 0 });
    expect(await checkDraft("  fix teh bug ", run)).toEqual({ issues: [{ original: "teh", suggestion: "the", reason: "Spelling", severity: "spelling" }], status: 200 });
    expect(seen).toEqual({ args: ["--check", "--json"], input: "fix teh bug" });
  });
  test("no issues is a good answer; an issue that changes nothing is dropped", async () => {
    expect(await checkDraft("fine", found([]))).toEqual({ issues: [], status: 200 });
    expect((await checkDraft("fine", found([{ original: "a", suggestion: "a", reason: "", severity: "x" }]))).issues).toEqual([]);
  });
  test("an empty draft never reaches the command; a dead helper and output that is not JSON each say so", async () => {
    let calls = 0;
    expect((await checkDraft("  ", async () => (calls++, { out: "", err: "", code: 0 }))).status).toBe(400);
    expect(calls).toBe(0);
    expect((await checkDraft("hi", async () => ({ out: "", err: "wording: connect ECONNREFUSED\nstack", code: 1 }))).error).toBe("wording: connect ECONNREFUSED");
    expect((await checkDraft("hi", ok("No issues found."))).status).toBe(502);
  });
});

describe("POST /api/wording/check", () => {
  const curl = new URL("http://x:4790/api/wording/check");
  test("needs the token and a text, and answers the issues", async () => {
    const body = (b: unknown, auth: string | null = `Bearer ${TOKEN}`) => new Request(curl.href, { method: "POST", headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: JSON.stringify(b) });
    expect((await handleWording(body({ text: "hi" }, null), curl, TOKEN, ok("{}")))?.status).toBe(401);
    expect((await handleWording(body({ text: 3 }), curl, TOKEN, ok("{}")))?.status).toBe(400);
    const r = await handleWording(body({ text: "teh" }), curl, TOKEN, async () => ({ out: JSON.stringify({ issues: [{ original: "teh", suggestion: "the", reason: "Spelling", severity: "spelling" }] }), err: "", code: 0 }));
    expect(await r?.json()).toEqual({ ok: true, issues: [{ original: "teh", suggestion: "the", reason: "Spelling", severity: "spelling" }] });
    expect((await handleWording(body({ text: "hi" }), curl, TOKEN, async () => ({ out: "", err: "helper is down", code: 1 })))?.status).toBe(502);
  });
});
