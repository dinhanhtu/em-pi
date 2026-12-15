import { describe, expect, test } from "bun:test";
import { docListScrollKey, docScrollKey, docScrollTarget, gitTabScrollKey, storedDoc, withDoc } from "../web/src/docMemory.ts";
import { PLACE_FRESH_MS } from "../web/src/scrollMemory.ts";

const NOW = 1_800_000_000_000;

describe("withDoc and storedDoc", () => {
  test("the file open in a project comes back for that project only", () => {
    const raw = withDoc(null, "/api/git/a", "docs/plan.md", NOW);
    expect(storedDoc(raw, "/api/git/a", NOW + 1000)).toBe("docs/plan.md");
    expect(storedDoc(raw, "/api/git/b", NOW + 1000)).toBeNull();
  });

  test("a second project keeps the first one's file", () => {
    const raw = withDoc(withDoc(null, "a", "A.md", NOW), "b", "B.md", NOW + 1);
    expect([storedDoc(raw, "a", NOW + 2), storedDoc(raw, "b", NOW + 2)]).toEqual(["A.md", "B.md"]);
  });

  test("going back to the list forgets the file", () => {
    const raw = withDoc(withDoc(null, "a", "A.md", NOW), "a", null, NOW + 1);
    expect(storedDoc(raw, "a", NOW + 2)).toBeNull();
  });

  test("a visit older than the wait opens the list, as a list's place does", () => {
    const raw = withDoc(null, "a", "A.md", NOW);
    expect(storedDoc(raw, "a", NOW + PLACE_FRESH_MS)).toBe("A.md");
    expect(storedDoc(raw, "a", NOW + PLACE_FRESH_MS + 1)).toBeNull();
  });

  test("a stale project is dropped when another is written", () => {
    const raw = withDoc(withDoc(null, "old", "O.md", NOW), "new", "N.md", NOW + PLACE_FRESH_MS + 5);
    expect(Object.keys(JSON.parse(raw))).toEqual(["new"]);
  });

  test("only the 20 newest projects are kept", () => {
    let raw: string | null = null;
    for (let i = 0; i < 25; i++) raw = withDoc(raw, `p${i}`, "R.md", NOW + i);
    const keys = Object.keys(JSON.parse(raw!));
    expect(keys).toHaveLength(20);
    expect(keys).not.toContain("p0");
    expect(keys).toContain("p24");
  });

  test("a corrupt or hand-edited line is read as nothing", () => {
    for (const raw of [null, "", "{", "[]", "null", '{"a":{"path":3,"at":"x"}}', '{"a":null}']) expect(storedDoc(raw, "a", NOW)).toBeNull();
    expect(JSON.parse(withDoc("{", "a", "A.md", NOW))).toEqual({ a: { path: "A.md", at: NOW } });
  });
});

describe("docScrollTarget", () => {
  const base = "/api/panes/%253/git";

  test("waits until the file list has loaded before holding a scroll key", () => {
    expect(docScrollTarget(base, null, null, false)).toBeNull();
    expect(docScrollTarget(base, "README.md", null, false)).toBeNull();
  });

  test("holds a list key when no file is open", () => {
    expect(docScrollTarget(base, null, null, true)).toBe(docListScrollKey(base));
  });

  test("holds no key while the opened file is still loading or switched from another file", () => {
    expect(docScrollTarget(base, "B.md", null, true)).toBeNull();
    // Prevents A.md's scrollTop from overwriting B.md on the render before setDoc(null) lands.
    expect(docScrollTarget(base, "B.md", "A.md", true)).toBeNull();
  });

  test("holds no key for archify HTML pages, which scroll inside their own frame", () => {
    expect(docScrollTarget(base, "arch.html", "arch.html", true)).toBeNull();
  });

  test("holds the document's own key once that Markdown file has loaded", () => {
    expect(docScrollTarget(base, "docs/plan.md", "docs/plan.md", true)).toBe(docScrollKey(base, "docs/plan.md"));
    expect(gitTabScrollKey(base, "changes")).toBe(`git:${base}:changes`);
    expect(gitTabScrollKey(base, "history")).toBe(`git:${base}:history`);
  });
});
