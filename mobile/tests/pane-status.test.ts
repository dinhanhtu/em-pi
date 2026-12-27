import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ompTurn, turnOf } from "../omp-turn.ts";
import { agentBusy, paneStatus } from "../pane-status.ts";

describe("paneStatus", () => {
  test("a pane without an agent is idle even when its output changes", () => {
    expect(paneStatus(null, "make: building", true, null)).toBe("idle");
  });
  test("changing output is working; quiet output is idle", () => {
    expect(paneStatus("claude", "thinking", true, null)).toBe("working");
    expect(paneStatus("claude", "done.", false, null)).toBe("idle");
  });
  test("a question at the end of quiet output needs you, and wins over working", () => {
    expect(paneStatus("claude", "Run the tests? (y/n)", false, null)).toBe("attention");
    const claudeMenu = ["────────────", "Which database?", " ❯ 1. Postgres", "   2. SQLite", " Esc to cancel"].join("\n");
    expect(paneStatus("claude", claudeMenu, true, null)).toBe("attention");
  });
});

const msg = (role: string, extra = "") => `{"type":"message","id":"x","message":{"role":"${role}","content":[{"type":"text","text":"hi"}]${extra}}}`;
const assistant = (stop: string) => msg("assistant", `,"stopReason":"${stop}"`);

describe("turnOf: where an omp turn stands, from the end of its log", () => {
  test("an assistant message that stopped means the turn is done, even after noise records", () => {
    expect(turnOf([msg("user"), assistant("stop"), '{"type":"model_usage"}', msg("fileMention")].join("\n"))).toBe("done");
  });
  test("a user message, a tool result or an assistant tool call means it is still going", () => {
    expect(turnOf([assistant("stop"), msg("user")].join("\n"))).toBe("running");
    expect(turnOf([msg("user"), assistant("toolUse"), msg("toolResult")].join("\n"))).toBe("running");
    expect(turnOf([msg("user"), assistant("toolUse")].join("\n"))).toBe("running");
  });
  test("an aborted or failed turn is over", () => {
    expect(turnOf([msg("user"), assistant("aborted")].join("\n"))).toBe("done");
    expect(turnOf([msg("user"), assistant("error")].join("\n"))).toBe("done");
  });
  test("text that quotes the stop key does not end the turn; a cut-off message and an empty tail say nothing", () => {
    const quoting = `{"type":"message","id":"x","message":{"role":"assistant","content":[{"type":"text","text":"\\"stopReason\\":\\"stop\\""}],"stopReason":"toolUse"}}`;
    expect(turnOf(quoting)).toBe("running");
    expect(turnOf(`{"type":"message","id":"x","message":{"role":"assistant","content":[{"type":"text","text":"cut`)).toBeNull();
    expect(turnOf('{"type":"model_usage"}')).toBeNull();
  });
});

describe("agentBusy: an omp's log wins over its ticking screen", () => {
  const dir = mkdtempSync(join(tmpdir(), "turn-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const log = (name: string, lines: string[]) => {
    const f = join(dir, name);
    writeFileSync(f, lines.join("\n") + "\n");
    return f;
  };
  test("a finished turn is idle although the screen keeps changing", () => {
    expect(agentBusy("omp", true, log("done.jsonl", [msg("user"), assistant("stop")]))).toBe(false);
  });
  test("a finished turn that is waiting on a background job is still working", () => {
    const done = log("bg.jsonl", [msg("user"), assistant("stop")]);
    const screen = "Subagents 1 running\n\n  Waiting for background job audit-t2; agent audit\n\n" + "\u2500".repeat(40) + "\n  high Sonnet 5.5";
    expect(agentBusy("omp", false, done, screen)).toBe(true);
    // With several jobs omp says "Waiting for 2 background jobs: a, b".
    expect(agentBusy("omp", false, done, "Subagents 2 running\n\n  Waiting for 2 background jobs: SonusGlass, PiGlass\n\n" + "\u2500".repeat(40) + "\n  high Sonnet 5.5")).toBe(true);
    expect(agentBusy("omp", false, done, "all done\n" + "x\n".repeat(20))).toBe(false);
    expect(agentBusy("omp", false, done, "Waiting for background job old\n" + "later output\n".repeat(20))).toBe(false);
  });
  test("a turn in progress is working although the screen is still", () => {
    expect(agentBusy("omp", false, log("run.jsonl", [msg("user"), assistant("toolUse")]))).toBe(true);
  });
  test("an unreadable or unknown log, or another agent, uses the screen", () => {
    expect(agentBusy("omp", true, join(dir, "missing.jsonl"))).toBe(true);
    expect(agentBusy("omp", true, null)).toBe(true);
    expect(agentBusy("claude", true, log("c.jsonl", [msg("user"), assistant("stop")]))).toBe(true);
  });
  test("a turn that wrote nothing for 30 minutes is a crashed log: the screen decides", () => {
    const f = log("old.jsonl", [msg("user")]);
    expect(ompTurn(f, Date.now() + 31 * 60_000)).toBeNull();
    expect(ompTurn(f)).toBe("running");
  });
});
