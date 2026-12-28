// The web side of VI: translateText answers null instead of throwing when the helper is down.
// The poster is a stub, so the test does not load the DOM-bound api layer.

import { describe, expect, test } from "bun:test";
import { translateText } from "../web/src/translateLogic.ts";
import type { Post } from "../web/src/types/post.ts";

const answering = (body: unknown): Post => (async () => body) as unknown as Post;
const failing = (message: string): Post => (async () => { throw new Error(message); }) as unknown as Post;

describe("translateText", () => {
  test("gives back the Vietnamese words the server sends", async () => {
    expect(await translateText(answering({ ok: true, vi: "Pane đang rảnh" }), "The pane is idle", "em-pi")).toBe("Pane đang rảnh");
  });
  test("a refused, dead or offline helper answers null, never a throw", async () => {
    expect(await translateText(failing("the translation helper is not running"), "hello", "em-pi")).toBeNull();
    expect(await translateText(failing("Load failed"), "hello", "em-pi")).toBeNull();
  });
  test("an answer with no words is null", async () => {
    expect(await translateText(answering({ ok: true }), "hello", "em-pi")).toBeNull();
  });
  test("empty words are not billed a call", async () => {
    let called = 0;
    const post = (async () => { called++; return { vi: "x" }; }) as unknown as Post;
    expect(await translateText(post, "   ", "em-pi")).toBeNull();
    expect(called).toBe(0);
  });
});
