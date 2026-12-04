import { describe, expect, test } from "bun:test";
import { searchSources, type Source } from "../search-all.ts";
import { searchedNote } from "../web/src/logic.ts";
import { parseHash, sessionHash } from "../web/src/hash.ts";

const hit = (id: string) => ({ id, at: 10, ts: "", kind: "user" as const, snippet: id });
const src = (id: string, updated: number, hits: string[] | Error): Source => ({
  id, agent: "omp", project: "p", title: id, updated,
  search: async () => {
    if (hits instanceof Error) throw hits;
    return { hits: hits.map(hit), cursor: null, size: 1 };
  },
});

describe("searchSources", () => {
  test("keeps source order, drops sessions without hits and caps hits per session", async () => {
    const found = await searchSources([src("a", 3, ["1", "2", "3"]), src("b", 2, []), src("c", 1, ["4"])], "x", { perSession: 2 });
    expect(found.results.map((r) => [r.id, r.hits.length])).toEqual([["a", 2], ["c", 1]]);
    expect(found).toMatchObject({ searched: 3, total: 3, partial: false });
  });

  test("a session that cannot be read does not stop the others", async () => {
    const found = await searchSources([src("a", 2, new Error("gone")), src("b", 1, ["1"])], "x");
    expect(found.results.map((r) => r.id)).toEqual(["b"]);
    expect(found.searched).toBe(2);
  });

  test("stops starting new sessions once the time is up and says so", async () => {
    let t = 0;
    const slow = (id: string): Source => ({ ...src(id, 1, ["1"]), search: async () => { t += 5000; return { hits: [hit("1")], cursor: null, size: 1 }; } });
    const found = await searchSources([slow("a"), slow("b"), slow("c")], "x", { budgetMs: 8000, concurrency: 1, now: () => t });
    expect(found.searched).toBe(2);
    expect(found).toMatchObject({ total: 3, partial: true });
  });
});

describe("search result links", () => {
  test("carry the words and read back with them", () => {
    expect(parseHash(sessionHash("s 1", 42, "m1", "foo bar"))).toEqual({ name: "session", id: "s 1", jump: { at: 42, hit: "m1", q: "foo bar" } });
    expect(parseHash(sessionHash("s1", 42, "m1"))).toEqual({ name: "session", id: "s1", jump: { at: 42, hit: "m1" } });
  });
  test("searchedNote says when the list is not complete", () => {
    expect(searchedNote({ results: [1], searched: 80, total: 120, partial: true })).toContain("80 of the latest 120");
    expect(searchedNote({ results: [], searched: 5, total: 5, partial: false })).toBe("No session has those words · looked through the latest 5");
  });
});

import { packDraft, unpackDraft } from "../web/src/logic.ts";
describe("message drafts", () => {
  test("round trip, empty saves nothing, old or damaged ones read as empty", () => {
    const day = 86_400_000;
    expect(unpackDraft(packDraft("half a mess", 1000), 1000 + day)).toBe("half a mess");
    expect(packDraft("  \n", 1000)).toBeNull();
    expect(unpackDraft(packDraft("old", 0), 8 * day)).toBe("");
    for (const bad of [null, "", "{", "[]", '{"t":1,"at":2}', '{"t":"x"}']) expect(unpackDraft(bad, 5)).toBe("");
  });
});

import { pushRecent, unpackRecent } from "../web/src/logic.ts";
describe("recent messages", () => {
  test("newest first, no repeats, capped, blank ignored", () => {
    expect(pushRecent(["b", "a"], " a ")).toEqual(["a", "b"]);
    expect(pushRecent(["a"], "  ")).toEqual(["a"]);
    let l: string[] = [];
    for (let i = 0; i < 30; i++) l = pushRecent(l, `m${i}`);
    expect(l.length).toBe(20);
    expect(l[0]).toBe("m29");
  });
  test("damaged storage reads as empty", () => {
    expect(unpackRecent("{")).toEqual([]);
    expect(unpackRecent('{"a":1}')).toEqual([]);
    expect(unpackRecent('["x",3,"y"]')).toEqual(["x", "y"]);
    expect(unpackRecent(null)).toEqual([]);
  });
});
