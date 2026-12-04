import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readForward } from "../transcript-forward.ts";
import { searchPage } from "../transcript-search.ts";

const root = mkdtempSync(join(tmpdir(), "em-pi-search-"));
const file = join(root, "s.jsonl");
const msg = (id: string, role: string, content: unknown, extra: object = {}) =>
  JSON.stringify({ type: "message", id, timestamp: "2026-12-03T00:00:00Z", message: { role, content, ...extra } });
const text = (t: string) => [{ type: "text", text: t }];

// 400 filler messages of ~6 KB (a few MB, several chunks), with the words to find placed among them.
beforeAll(() => {
  const lines: string[] = [JSON.stringify({ type: "session", id: "x" })];
  for (let i = 0; i < 400; i++) {
    const extra = i === 10 ? " the Needle first" : i === 200 ? " needle in the middle" : i === 390 ? " NEEDLE last" : "";
    lines.push(msg(`q${i}`, "user", text(`question ${i}${extra} ` + "x".repeat(6000))));
    lines.push(msg(`a${i}`, "assistant", [{ type: "thinking", thinking: "secret plan" }, ...text(`answer ${i}`), { type: "toolCall", name: "bash", arguments: { command: `echo ${i}` } }]));
  }
  lines.push(msg("quote", "user", text('say "hi"\nthere')));
  writeFileSync(file, lines.join("\n") + "\n");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("searchPage", () => {
  test("finds a word anywhere, any case, newest first", async () => {
    const r = await searchPage(file, "needle");
    expect(r.hits.map((h) => h.id)).toEqual(["q390:0", "q200:0", "q10:0"]);
    expect(r.cursor).toBeNull();
    expect(r.hits[0]!.snippet).toContain("NEEDLE last");
    expect(r.hits[0]!.kind).toBe("user");
  });

  test("carries on from the cursor when a call stops at its match limit, with nothing missed or repeated", async () => {
    const ids: string[] = [];
    let cursor: number | undefined;
    let calls = 0;
    for (;;) {
      const r = await searchPage(file, "question 1", cursor, 7);
      ids.push(...r.hits.map((h) => h.id));
      calls++;
      if (r.cursor === null) break;
      cursor = r.cursor;
    }
    const want = Array.from({ length: 400 }, (_, i) => i).filter((i) => `question ${i}`.startsWith("question 1") || `question ${i}`.includes("question 1")).reverse().map((i) => `q${i}:0`);
    expect(ids).toEqual(want);
    expect(calls).toBeGreaterThan(5);
  });

  test("a hit opens at its line: reading forward from `at` starts with that message", async () => {
    const [hit] = (await searchPage(file, "in the middle")).hits;
    const page = await readForward(file, hit!.at, 3);
    expect(page.entries[0]!.id).toBe("q200:0");
  });

  test("only what the transcript shows matches: thinking blocks do not, tool calls do", async () => {
    expect((await searchPage(file, "secret plan")).hits).toEqual([]);
    const tool = (await searchPage(file, "echo 399")).hits;
    expect(tool.map((h) => [h.id, h.kind, h.tool])).toEqual([["a399:2", "tool", "bash"]]);
  });

  test("a query with a quote or a line break is found despite JSON escaping", async () => {
    expect((await searchPage(file, 'say "hi"')).hits.map((h) => h.id)).toEqual(["quote:0"]);
    expect((await searchPage(file, "hi\"\nthere")).hits.map((h) => h.id)).toEqual(["quote:0"]);
  });

  test("no match is an empty answer that has reached the start", async () => {
    const r = await searchPage(file, "zebra crossing");
    expect(r).toMatchObject({ hits: [], cursor: null });
  });
});
