import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askPlanner } from "../oneshot.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-oneshot-test-"));
const saved = { omp: process.env.EM_ROUTINE_OMP_BIN, agy: process.env.EM_AGY_BIN };
afterAll(() => {
  for (const [k, v] of [["EM_ROUTINE_OMP_BIN", saved.omp], ["EM_AGY_BIN", saved.agy]] as const) v === undefined ? delete process.env[k] : (process.env[k] = v);
  rmSync(tmp, { recursive: true, force: true });
});

/** A fake binary that prints its own name and the arguments it was given. */
const fake = (name: string) => {
  const p = join(tmp, name);
  writeFileSync(p, `#!/bin/sh\necho "${name}: $*"\n`);
  chmodSync(p, 0o755);
  return p;
};

describe("which agent answers a one-shot", () => {
  test("agy/<model> goes to agy in plan mode with the prompt on -p=; any other name goes to omp", async () => {
    process.env.EM_AGY_BIN = fake("agy");
    process.env.EM_ROUTINE_OMP_BIN = fake("omp");
    const a = await askPlanner("hello -x", "agy/gemini-4-hydrogen-high");
    expect(a).toEqual({ ok: true, out: "agy: --mode plan --output-format text --model gemini-4-hydrogen-high -p=hello -x\n" });
    const o = await askPlanner("hello", "anthropic/claude-opus-5");
    expect(o.ok && o.out).toContain("omp: ");
    expect(o.ok && o.out).toContain("--model anthropic/claude-opus-5");
    const none = await askPlanner("hello", null);
    expect(none.ok && none.out).toStartWith("omp: ");
  });
});
