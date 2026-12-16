import { describe, expect, test } from "bun:test";
import { storedPlace, storedSort, storedWrap, withPlace } from "../web/src/explorerMemory.ts";
import { PLACE_FRESH_MS } from "../web/src/scrollMemory.ts";

const NOW = 1_800_000_000_000;
const ROOT = { dir: "", file: null };

describe("storedSort", () => {
  test("only a kept newest-first order counts; nothing or a stray line reads as by name", () => {
    expect(storedSort("newest")).toBe("newest");
    expect(storedSort("largest")).toBe("largest");
    expect(storedSort("name")).toBe("name");
    expect(storedSort(null)).toBe("name");
    expect(storedSort("oldest")).toBe("name");
  });
});

describe("storedWrap", () => {
  test("lines wrap only when the phone kept the choice on; nothing or a stray line reads as off", () => {
    expect(storedWrap("1")).toBe(true);
    expect(storedWrap("0")).toBe(false);
    expect(storedWrap(null)).toBe(false);
    expect(storedWrap("true")).toBe(false);
  });
});

describe("withPlace and storedPlace", () => {
  test("the folder and file left open come back for that pane only", () => {
    const raw = withPlace(null, "%1", { dir: "src/nested", file: "src/nested/big.txt" }, NOW);
    expect(storedPlace(raw, "%1", NOW + 1000)).toEqual({ dir: "src/nested", file: "src/nested/big.txt" });
    expect(storedPlace(raw, "%2", NOW + 1000)).toEqual(ROOT);
  });

  test("a second pane keeps the first one's place", () => {
    const raw = withPlace(withPlace(null, "a", { dir: "x", file: null }, NOW), "b", { dir: "y", file: null }, NOW + 1);
    expect([storedPlace(raw, "a", NOW + 2).dir, storedPlace(raw, "b", NOW + 2).dir]).toEqual(["x", "y"]);
  });

  test("a file open at the project root is kept, and the bare root keeps nothing", () => {
    const raw = withPlace(null, "a", { dir: "", file: "README.md" }, NOW);
    expect(storedPlace(raw, "a", NOW + 1).file).toBe("README.md");
    expect(storedPlace(withPlace(raw, "a", ROOT, NOW + 2), "a", NOW + 3)).toEqual(ROOT);
  });

  test("a visit older than the wait opens at the root", () => {
    const raw = withPlace(null, "a", { dir: "x", file: null }, NOW);
    expect(storedPlace(raw, "a", NOW + PLACE_FRESH_MS).dir).toBe("x");
    expect(storedPlace(raw, "a", NOW + PLACE_FRESH_MS + 1)).toEqual(ROOT);
  });

  test("only the 20 newest panes are kept", () => {
    let raw: string | null = null;
    for (let i = 0; i < 25; i++) raw = withPlace(raw, `p${i}`, { dir: "d", file: null }, NOW + i);
    const keys = Object.keys(JSON.parse(raw!));
    expect(keys).toHaveLength(20);
    expect(keys).not.toContain("p0");
  });

  test("a damaged line reads as the root", () => {
    expect(storedPlace("{nope", "a", NOW)).toEqual(ROOT);
    expect(storedPlace(JSON.stringify({ a: { dir: 3, at: NOW } }), "a", NOW)).toEqual(ROOT);
  });
});
