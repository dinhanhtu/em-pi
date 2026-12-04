import { afterEach, describe, expect, test } from "bun:test";
import { canShare, shareText } from "../web/src/share.ts";

const nav = globalThis.navigator as unknown as { share?: unknown };
const original = nav.share;
afterEach(() => {
  nav.share = original;
});

describe("sharing text with another app", () => {
  test("it is only offered where the browser can share", () => {
    nav.share = undefined;
    expect(canShare()).toBe(false);
    nav.share = async () => {};
    expect(canShare()).toBe(true);
  });

  test("the text goes to the share sheet with a title, and true says an app was chosen", async () => {
    const calls: unknown[] = [];
    nav.share = async (data: unknown) => void calls.push(data);
    expect(await shareText("line 1\nline 2", "em %12")).toBe(true);
    expect(calls).toEqual([{ title: "em %12", text: "line 1\nline 2" }]);
  });

  test("closing the sheet without choosing is not an error", async () => {
    nav.share = async () => {
      throw new DOMException("Share canceled", "AbortError");
    };
    expect(await shareText("x", "t")).toBe(false);
  });

  test("any other failure reaches the caller", async () => {
    nav.share = async () => {
      throw new DOMException("not allowed", "NotAllowedError");
    };
    await expect(shareText("x", "t")).rejects.toThrow("not allowed");
  });

  test("in the Android app the page's own bridge opens the sheet, and a browser share wins when both exist", async () => {
    const shared: unknown[] = [];
    const env = { EmPiAndroid: { share: (title: string, text: string) => void shared.push([title, text]) } };
    nav.share = undefined;
    expect(canShare(env)).toBe(true);
    expect(await shareText("body", "title", env)).toBe(true);
    expect(shared).toEqual([["title", "body"]]);
    const web: unknown[] = [];
    await shareText("b", "t", { ...env, navigator: { share: async (d) => void web.push(d) } });
    expect(web).toEqual([{ title: "t", text: "b" }]);
    expect(shared).toHaveLength(1);
    expect(canShare({})).toBe(false);
  });
});
