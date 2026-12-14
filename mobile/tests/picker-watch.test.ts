import { afterEach, beforeEach, describe, expect, jest, test } from "bun:test";
import { watchPicker } from "../web/src/pickerWatch.ts";

function source() {
  const fns = new Map<string, Set<() => void>>();
  return {
    addEventListener: (t: string, f: () => void) => void (fns.get(t) ?? fns.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: () => void) => void fns.get(t)?.delete(f),
    fire: (t: string) => [...(fns.get(t) ?? [])].forEach((f) => f()),
    count: () => [...fns.values()].reduce((n, s) => n + s.size, 0),
  };
}
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("watchPicker", () => {
  test("says so when nothing shows a picker opened, and leaves no listener behind", () => {
    const [win, doc, input] = [source(), source(), source()];
    let silent = 0;
    watchPicker({ win, doc, input }, 20, () => silent++);
    jest.advanceTimersByTime(50);
    expect(silent).toBe(1);
    expect(win.count() + doc.count() + input.count()).toBe(0);
  });

  test.each(["win", "doc", "input"])("stays quiet once the %s shows the picker opened", async (who) => {
    const s = { win: source(), doc: source(), input: source() };
    let silent = 0;
    watchPicker(s, 20, () => silent++);
    s[who as "win"].fire(who === "win" ? "blur" : who === "doc" ? "visibilitychange" : "cancel");
    jest.advanceTimersByTime(50);
    expect(silent).toBe(0);
    expect(s.win.count() + s.doc.count() + s.input.count()).toBe(0);
  });
});
