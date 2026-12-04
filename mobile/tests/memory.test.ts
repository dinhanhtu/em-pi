import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readMemory } from "../system.ts";

const dir = mkdtempSync(join(tmpdir(), "em-pi-mem-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const meminfo = (body: string) => {
  const f = join(dir, `m${Math.random()}`);
  writeFileSync(f, body);
  return f;
};

test("used memory is the total minus what is available, so cache that can be dropped is not counted", () => {
  const f = meminfo("MemTotal:       32000000 kB\nMemFree:         4000000 kB\nMemAvailable:   14000000 kB\nBuffers: 1 kB\nCached:  12000000 kB\nSwapTotal:      16000000 kB\nSwapFree:       13000000 kB\n");
  expect(readMemory(f)).toEqual({ totalBytes: 32000000 * 1024, usedBytes: 18000000 * 1024, swapUsedBytes: 3000000 * 1024 });
});

test("a machine with no swap reports none, and a file without the fields or a missing file reports nothing", () => {
  expect(readMemory(meminfo("MemTotal: 1000 kB\nMemAvailable: 400 kB\n"))).toEqual({ totalBytes: 1024000, usedBytes: 614400, swapUsedBytes: 0 });
  expect(readMemory(meminfo("MemTotal: 1000 kB\n"))).toBeNull();
  expect(readMemory(join(dir, "missing"))).toBeNull();
});

test("the real /proc/meminfo reads as a plausible figure", () => {
  const m = readMemory("/proc/meminfo");
  if (!m) return; // not Linux
  expect(m.totalBytes).toBeGreaterThan(0);
  expect(m.usedBytes).toBeGreaterThan(0);
  expect(m.usedBytes).toBeLessThanOrEqual(m.totalBytes);
});
