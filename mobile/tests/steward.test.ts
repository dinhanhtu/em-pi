import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Facts, prompt, speakable, startSteward, stewardState } from "../steward.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-steward-"));
const saved = process.env.EM_ROUTINE_OMP_BIN;
afterAll(() => {
  if (saved === undefined) delete process.env.EM_ROUTINE_OMP_BIN;
  else process.env.EM_ROUTINE_OMP_BIN = saved;
  rmSync(tmp, { recursive: true, force: true });
});

const facts: Facts = {
  name: "koufu-v1", agent: "omp", status: "attention", forMs: 5 * 60_000, model: "anthropic/claude-sonnet-5-5",
  context: { percent: 62.4, tokens: 624000 }, git: { branch: "main", changed: 3, ahead: 1, behind: 0 },
  conversation: "### Agent\n\nShall I push?", screen: "Allow tool? [y/n]",
};

describe("prompt", () => {
  test("a report states the facts, and the screen and conversation as data", () => {
    const p = prompt(facts, { ask: "", focus: "" });
    expect(p).toContain("waiting for the person");
    expect(p).toContain("62% full");
    expect(p).toContain("main, 3 changed files, 1 commits to push");
    expect(p).toContain("Shall I push?");
    expect(p).toContain("Allow tool? [y/n]");
    expect(p).toContain("Report:");
  });
  test("a question replaces the report, and the focus is carried", () => {
    const p = prompt(facts, { ask: "did the tests pass?", focus: "failing tests" });
    expect(p).toContain("The person asks: did the tests pass?");
    expect(p).not.toContain("Report:");
    expect(p).toContain("every report to cover: failing tests");
  });
  test("an unknown window is said in tokens", () => {
    expect(prompt({ ...facts, context: { percent: null, tokens: 182000 } }, { ask: "", focus: "" })).toContain("182000 tokens, window unknown");
  });
});

describe("speakable", () => {
  test("drops Markdown marks, lists and code so a voice does not read them", () => {
    expect(speakable("**Done.**\n- tests pass\n- `bun test` is green\n```\nrm -rf\n```\nNext: push.")).toBe("Done. tests pass bun test is green Next: push.");
  });
  test("cuts a long answer", () => {
    expect(speakable("word ".repeat(500)).length).toBeLessThanOrEqual(900);
  });
});

function fake(script: string): void {
  const bin = join(tmp, `omp-${Math.random().toString(36).slice(2)}`);
  writeFileSync(bin, `#!/bin/sh\nfor last; do :; done\nprintf %s "$last" > ${tmp}/prompt\nprintf '%s\\n' "$@" > ${tmp}/args\n${script}\n`);
  chmodSync(bin, 0o755);
  process.env.EM_ROUTINE_OMP_BIN = bin;
}

async function finished(id: string) {
  for (let i = 0; i < 100; i++) {
    const j = stewardState(id);
    if (j && j.state !== "working") return j;
    await Bun.sleep(50);
  }
  throw new Error("the job never finished");
}

describe("startSteward", () => {
  test("runs omp with the chosen model and the prompt, and keeps the speakable answer", async () => {
    fake("echo '**All quiet.** Nothing needs you.'");
    const s = startSteward("%1", facts, { ask: "", focus: "" }, "alibaba-token-plan/qwen3.6-flash");
    if (!s.ok) throw new Error(s.error);
    const j = await finished(s.id);
    expect(j).toMatchObject({ state: "done", text: "All quiet. Nothing needs you." });
    expect(readFileSync(`${tmp}/args`, "utf8")).toContain("--model\nalibaba-token-plan/qwen3.6-flash");
    expect(readFileSync(`${tmp}/prompt`, "utf8")).toContain("koufu-v1");
  });
  test("a failing omp is a failed job with its reason", async () => {
    fake("echo boom >&2; exit 1");
    const s = startSteward("%2", facts, { ask: "", focus: "" }, null);
    if (!s.ok) throw new Error(s.error);
    expect(await finished(s.id)).toMatchObject({ state: "failed", error: expect.stringContaining("boom") });
  });
  test("a second request for a pane that is still being written is refused", async () => {
    fake("sleep 1; echo ok");
    const a = startSteward("%3", facts, { ask: "", focus: "" }, null);
    expect(a.ok).toBe(true);
    expect(startSteward("%3", facts, { ask: "", focus: "" }, null)).toMatchObject({ ok: false, status: 429 });
    if (a.ok) await finished(a.id);
  });
  test("refuses a model name, or text, that omp should not be given", () => {
    expect(startSteward("%4", facts, { ask: "", focus: "" }, "--bad model")).toMatchObject({ ok: false, status: 400 });
    expect(startSteward("%4", facts, { ask: "x".repeat(501), focus: "" }, null)).toMatchObject({ ok: false, status: 400 });
  });
});
