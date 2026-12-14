import { describe, expect, test } from "bun:test";
import { inheritedPick, rememberPick } from "../web/src/runPick.ts";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("inheritedPick", () => {
  test("a routine never touched starts its runs closed", () => {
    expect(inheritedPick("daily", "time", memory())).toBe(false);
  });

  test("a run opened to Time makes the next run start on Time, but not on Flow", () => {
    const s = memory();
    rememberPick("daily", "time", true, s);
    expect(inheritedPick("daily", "time", s)).toBe(true);
    expect(inheritedPick("daily", "flow", s)).toBe(false);
  });

  test("closing it again is remembered too, and another routine is not touched", () => {
    const s = memory();
    rememberPick("daily", "time", true, s);
    rememberPick("daily", "time", false, s);
    rememberPick("other", "flow", true, s);
    expect(inheritedPick("daily", "time", s)).toBe(false);
    expect(inheritedPick("daily", "flow", s)).toBe(false);
  });

  test("storage that refuses reads or writes behaves as nothing remembered", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    rememberPick("daily", "time", true, broken);
    expect(inheritedPick("daily", "time", broken)).toBe(false);
  });
});
