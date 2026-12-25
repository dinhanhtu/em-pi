// The web side of VI: translateText answers null instead of throwing when the helper is down,
// and viOn keeps a project that is not in the list in English. The api layer is real; only fetch is stubbed.

process.env.EM_PI_USAGE = "0";
import { afterAll, describe, expect, test } from "bun:test";

(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const realFetch = globalThis.fetch;
const { translateText, viOn } = await import("../web/src/translateLogic.ts");

afterAll(() => { globalThis.fetch = realFetch; });

const answer = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

describe("translateText", () => {
  test("gives back the Vietnamese words the server sends", async () => {
    globalThis.fetch = (() => answer({ ok: true, vi: "Pane đang rảnh" })) as unknown as typeof fetch;
    expect(await translateText("The pane is idle", "em-pi")).toBe("Pane đang rảnh");
  });
  test("a refused, dead or offline helper answers null, never a throw", async () => {
    globalThis.fetch = (() => answer({ ok: false, error: "the translation helper is not running" }, 502)) as unknown as typeof fetch;
    expect(await translateText("hello", "em-pi")).toBeNull();
    globalThis.fetch = (async () => { throw new TypeError("Load failed"); }) as unknown as typeof fetch;
    expect(await translateText("hello", "em-pi")).toBeNull();
  });
  test("empty words are not billed a call", async () => {
    let called = 0;
    globalThis.fetch = (() => { called++; return answer({ ok: true, vi: "x" }); }) as unknown as typeof fetch;
    expect(await translateText("   ", "em-pi")).toBeNull();
    expect(called).toBe(0);
  });
});

describe("viOn", () => {
  test("no prefs yet, or a project not listed, stays English", () => {
    expect(viOn(null, "em-pi")).toBe(false);
    expect(viOn({ vi: ["phisio"], words: {} }, "phisio")).toBe(true);
    expect(viOn({ vi: ["phisio"], words: {} }, "em-pi")).toBe(false);
  });
});
