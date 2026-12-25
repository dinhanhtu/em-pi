import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deskPrompt, mentions, type DeskPane } from "../steward-desk.ts";
import { takeSends } from "../steward-sends.ts";
import { type Facts, prompt, speakable, startJob, startSteward, stewardState } from "../steward.ts";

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
    expect(p).toContain("Always write in English");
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

describe("startJob", () => {
  test("the projects the finish step offers to open come back with the answer, and a job without them offers none", async () => {
    fake("echo 'Nothing is open in sah.'");
    const a = startJob("t1", "p", { ask: "", focus: "" }, null, (raw) => ({ text: raw, sends: [], opens: ["sah"] }));
    if (!a.ok) throw new Error(a.error);
    expect(await finished(a.id)).toMatchObject({ state: "done", opens: ["sah"] });
    const b = startJob("t2", "p", { ask: "", focus: "" }, null);
    if (!b.ok) throw new Error(b.error);
    expect(await finished(b.id)).toMatchObject({ state: "done", opens: [] });
  });
  test("a failed answer offers nothing to open", async () => {
    fake("exit 1");
    const a = startJob("t3", "p", { ask: "", focus: "" }, null, (raw) => ({ text: raw, sends: [], opens: ["sah"] }));
    if (!a.ok) throw new Error(a.error);
    const j = await finished(a.id);
    expect(j.state).toBe("failed");
    expect(j.opens).toBeUndefined();
  });
});

describe("deskPrompt", () => {
  const pane = (over: Partial<DeskPane>): DeskPane => ({ paneId: "%1", name: "koufu", folder: "koufu", agent: "omp", status: "idle", forMs: 60_000, model: null, contextPercent: null, git: null, lastPrompt: null, lastReply: null, ghost: null, screen: null, transcript: null, ...over });
  test("a pane that waits is numbered and marked, with its screen, and a question replaces the report", () => {
    const p = deskPrompt([pane({ status: "attention", screen: "Allow tool?\n[y/n]", contextPercent: 91.2 }), pane({ name: "em-pi" })], { ask: "which first?", focus: "" }, 3);
    expect(p).toContain("1. koufu (omp): WAITING for the person 60 s");
    expect(p).toContain("2. em-pi (omp)");
    expect(p).toContain("context 91%");
    expect(p).toContain("screen: Allow tool? | [y/n]");
    expect(p).toContain("(3 more not shown)");
    expect(p).toContain("The person asks: which first?");
    expect(p).not.toContain("Report:");
  });
  test("a named pane brings its conversation, and a project with no agent open its last saved session", () => {
    const p = deskPrompt([pane({ transcript: "### You\n\nfix the login" })], { ask: "what is koufu fixing?", focus: "" }, 0, [{ name: "sah", note: "its last saved session, 2 h ago:", transcript: "### Agent\n\nmigrated" }, { name: "x", note: "no saved session was found.", transcript: "" }]);
    expect(p).toContain("Recent conversation of pane 1 (koufu):\n### You\n\nfix the login");
    expect(p).toContain("No agent is open in sah; its last saved session, 2 h ago:\n### Agent\n\nmigrated");
    expect(p).toContain("No agent is open in x; no saved session was found.");
  });
  test("a report nobody asked for offers no SEND lines", () => {
    expect(deskPrompt([pane({})], { ask: "", focus: "" })).not.toContain("SEND");
  });
});

describe("mentions", () => {
  test("a spoken or partial name still names the pane", () => {
    expect(mentions("My raspberry does not route sound, let us fix", "raspberry-pi-3b")).toBe(true);
    expect(mentions("tell em pi to commit", "em-pi")).toBe(true);
    expect(mentions("ask koufu v1 about it", "koufu-v1")).toBe(true);
  });
  test("a short or unrelated word does not", () => {
    expect(mentions("what is the pi doing", "raspberry-pi-3b")).toBe(false);
    expect(mentions("check the dashboard", "pi-dash")).toBe(false);
    expect(mentions("anything", null)).toBe(false);
  });
});

describe("takeSends", () => {
  const panes = [{ paneId: "%1", name: "koufu" }, { paneId: "%2", name: "em-pi" }];
  test("takes the SEND lines out of the answer and maps the pane number to its pane", () => {
    const r = takeSends("Ready to send.\nSEND 2: push the fix\nsend 9: nobody\nSEND 2: again", panes, new Set(["%1", "%2"]));
    expect(r.text).toBe("Ready to send.");
    expect(r.sends).toEqual([{ paneId: "%2", name: "em-pi", text: "push the fix" }]);
  });
  test("finds a SEND line that follows a sentence on the same line", () => {
    const r = takeSends("It is ready for your approval. SEND 1: push now", panes, new Set(["%1"]));
    expect(r.text).toBe("It is ready for your approval.");
    expect(r.sends).toEqual([{ paneId: "%1", name: "koufu", text: "push now" }]);
  });
  test("one card per project even when the model words the line a little differently for each of its panes", () => {
    const many = [{ paneId: "%1", name: "em-pi" }, { paneId: "%2", name: "em-pi" }, { paneId: "%3", name: "koufu" }];
    const r = takeSends("SEND 1: add a dot\nSEND 2: add a dot.\nSEND 3: add a dot", many, new Set(["%1", "%2", "%3"]));
    expect(r.sends.map((s) => s.paneId)).toEqual(["%1", "%3"]);
  });
  test("drops the lines, and proposes nothing, for a pane the person did not name", () => {
    expect(takeSends("A report.\nSEND 1: rm everything", panes, new Set())).toEqual({ text: "A report.", sends: [] });
    expect(takeSends("Done.\nSEND 1: a\nSEND 2: b", panes, new Set(["%2"])).sends.map((s) => s.paneId)).toEqual(["%2"]);
  });
});
