import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSessions } from "../routine-sessions.ts";
import { recordBlocked } from "../../extensions/guard-unattended.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const C = "33333333-3333-4333-8333-333333333333";
let root = "";
let state = "";
let sessions = "";
const D = "44444444-4444-4444-8444-444444444444";
const saved = { claude: process.env.CLAUDE_DIR, ledger: process.env.EM_AGENT_USAGE, agy: process.env.AGY_DIR };

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "rs-"));
  state = join(root, "state");
  sessions = join(root, "sessions");
  mkdirSync(join(state, "runs", "daily"), { recursive: true });
  mkdirSync(join(sessions, "-code-shop"), { recursive: true });
  const run = {
    routine: "daily", key: "2026-12-07", status: "running", manual: false, started: "2026-12-07T09:00:00+08:00",
    steps: {
      scan: { status: "done", started: "2026-12-07T09:00:01+08:00" },
      "fix#1/implement": { status: "done", started: "2026-12-07T09:20:00+08:00", session: B },
      "fix#0/implement": { status: "failed", started: "2026-12-07T09:10:00+08:00", session: A },
      "fix#2/implement": { status: "done", started: "2026-12-07T09:30:00+08:00", session: C }, // no session file: a plain command
      "fix#1/report": { status: "pending", started: "2026-12-07T09:25:00+08:00", session: B }, // the same session as fix#1/implement
      weird: { status: "done", started: "2026-12-07T09:40:00+08:00", session: "../../etc/passwd" },
    },
  };
  writeFileSync(join(state, "runs", "daily", "2026-12-07.json"), JSON.stringify(run));
  // A Claude Code step keeps the id the engine gave it; the real ~/.claude, ~/.gemini and usage ledger stay out of the way.
  process.env.CLAUDE_DIR = join(root, "claude");
  process.env.AGY_DIR = join(root, "agy");
  process.env.EM_AGENT_USAGE = join(root, "ledger.jsonl");
  mkdirSync(join(root, "claude", "projects", "-code-shop"), { recursive: true });
  writeFileSync(join(root, "claude", "projects", "-code-shop", `${D}.jsonl`), `${JSON.stringify({ type: "user", message: { content: "Fix PKF-9 login" } })}\n`);
  writeFileSync(join(state, "runs", "daily", "2026-12-08.json"), JSON.stringify({ routine: "daily", key: "2026-12-08", status: "done", manual: false, started: "2026-12-08T09:00:00+08:00", steps: { "fix#0/implement": { status: "done", started: "2026-12-08T09:10:00+08:00", session: D } } }));
  for (const [id, title] of [[A, "Fix PKF-1"], [B, "Fix PKF-2"]] as const) {
    writeFileSync(join(sessions, "-code-shop", `2026-12-07T01-00-00-000Z_${id}.jsonl`), `${JSON.stringify({ type: "session", id, cwd: "/code/shop", title })}\n`);
  }
});
afterAll(() => {
  rmSync(root, { recursive: true, force: true });
  for (const [k, v] of [["CLAUDE_DIR", saved.claude], ["EM_AGENT_USAGE", saved.ledger], ["AGY_DIR", saved.agy]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("the agent sessions of a routine run", () => {
  test("a step run by Claude Code is listed with its agent, and has no context figure to show", async () => {
    const list = await runSessions("daily", "2026-12-08", state, sessions);
    expect(list).toEqual([{ step: "fix#0/implement", status: "done", id: D, agent: "claude", title: "Fix PKF-9 login", context: null, needsYou: null }]);
  });


  test("steps with a session file are listed in the order they began; a step with none, or an id that is no UUID, is left out", async () => {
    const list = await runSessions("daily", "2026-12-07", state, sessions);
    expect(list?.map((s) => [s.step, s.status, s.id, s.title])).toEqual([
      ["fix#0/implement", "failed", A, "Fix PKF-1"],
      ["fix#1/implement, fix#1/report", "pending", B, "Fix PKF-2"],
    ]);
  });

  test("steps that share one session are one entry, named after all of them; a session with no title carries the start of its id", async () => {
    const list = await runSessions("daily", "2026-12-07", state, sessions);
    expect(list).toHaveLength(2);
    writeFileSync(join(sessions, "-code-shop", `2026-12-07T01-00-00-000Z_${C}.jsonl`), `${JSON.stringify({ type: "session", id: C, cwd: "/code/shop" })}\n`);
    const withC = await runSessions("daily", "2026-12-07", state, sessions);
    expect(withC?.find((x) => x.id === C)?.title).toBe("(untitled) 33333333");
    rmSync(join(sessions, "-code-shop", `2026-12-07T01-00-00-000Z_${C}.jsonl`));
  });

  test("a session carries how full its context is: the prompt of its last reply against the model's window; none before a reply", async () => {
    const reply = { type: "message", message: { role: "assistant", model: "m", usage: { input: 100, cacheRead: 40_000, cacheWrite: 900 } } };
    writeFileSync(join(sessions, "-code-shop", `2026-12-07T01-00-00-000Z_${A}.jsonl`), `${JSON.stringify({ type: "session", id: A, cwd: "/code/shop", title: "Fix PKF-1" })}\n${JSON.stringify(reply)}\n`);
    // A later clock, because a file's context is remembered for 10 s and the tests above have read it.
    const list = await runSessions("daily", "2026-12-07", state, sessions, Date.now() + 60_000);
    expect(list?.find((x) => x.id === A)?.context).toMatchObject({ tokens: 41_000, model: "m" });
    expect(list?.find((x) => x.id === B)?.context).toBeNull();
    writeFileSync(join(sessions, "-code-shop", `2026-12-07T01-00-00-000Z_${A}.jsonl`), `${JSON.stringify({ type: "session", id: A, cwd: "/code/shop", title: "Fix PKF-1" })}\n`);
  });

  test("a command an unattended agent was refused shows on its session, the latest one", async () => {
    const env = { EM_ROUTINES_STATE: state, EM_STEP_SESSION: A };
    recordBlocked("rm -rf ~/Documents/old", "Blocked by dcg (nobody to ask): x", env);
    recordBlocked("psql -c 'DROP TABLE t'", "Blocked by dcg (nobody to ask): y", env);
    const list = await runSessions("daily", "2026-12-07", state, sessions);
    expect(list?.map((s) => s.needsYou)).toEqual(["psql -c 'DROP TABLE t'", null]);
  });

  test("an unknown run, or a name or key that could reach another folder, gives null", async () => {
    expect(await runSessions("daily", "2099-01-01", state, sessions)).toBeNull();
    expect(await runSessions("../daily", "2026-12-07", state, sessions)).toBeNull();
    expect(await runSessions("daily", "../x", state, sessions)).toBeNull();
  });
});

describe("recordBlocked", () => {
  test("writes nothing outside a routine step or for an id that is no UUID, and keeps the last ten", () => {
    const dir = mkdtempSync(join(tmpdir(), "rb-"));
    try {
      recordBlocked("ls", "r", { EM_ROUTINES_STATE: dir });
      recordBlocked("ls", "r", { EM_ROUTINES_STATE: dir, EM_STEP_SESSION: "../x" });
      expect(Bun.file(join(dir, "needs-you")).size).toBe(0); // no folder was made
      for (let i = 0; i < 12; i++) recordBlocked(`cmd ${i}`, "r", { EM_ROUTINES_STATE: dir, EM_STEP_SESSION: C });
      const list = JSON.parse(require("node:fs").readFileSync(join(dir, "needs-you", `${C}.json`), "utf8")) as { command: string }[];
      expect([list.length, list[0]!.command, list.at(-1)!.command]).toEqual([10, "cmd 2", "cmd 11"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
