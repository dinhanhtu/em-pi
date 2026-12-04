import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_LEVEL, readLevel, saveLevel, validLevel } from "../quota-level.ts";

const dir = mkdtempSync(join(tmpdir(), "qlevel-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("quota warning level", () => {
  test("only the offered levels are valid", () => {
    expect([5, 10, 20, 30].every(validLevel)).toBe(true);
    expect([0, 15, 100, "10", null].some(validLevel)).toBe(false);
  });
  test("a saved level is read back; a missing or damaged file means the default", () => {
    const f = join(dir, "a.json");
    expect(readLevel(f)).toBe(DEFAULT_LEVEL);
    saveLevel(20, f);
    expect(readLevel(f)).toBe(20);
    writeFileSync(f, '{"level":7}');
    expect(readLevel(f)).toBe(DEFAULT_LEVEL);
    writeFileSync(f, "not json");
    expect(readLevel(f)).toBe(DEFAULT_LEVEL);
  });
});
