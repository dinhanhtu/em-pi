import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readTitle } from "../session-title.ts";

const id = "0b8c6b2e-1f3a-4c5d-8e9f-a1b2c3d4e5f6";
const file = (lines: object[]): string => {
  const f = join(mkdtempSync(join(tmpdir(), "title-")), `2026_${id}.jsonl`);
  writeFileSync(f, lines.map((l) => JSON.stringify(l)).join("\n"));
  return f;
};

test("the title record omp rewrites wins, without its icon glyph", async () => {
  const f = file([{ type: "title", title: "\ue0a0 Wrap the pane list" }, { type: "session", id, cwd: "/w/em-pi" }]);
  expect(await readTitle(f)).toBe("Wrap the pane list");
});

test("a session omp has not titled yet has none, not '(untitled)'", async () => {
  expect(await readTitle(file([{ type: "session", id, cwd: "/w/em-pi" }]))).toBeNull();
});
