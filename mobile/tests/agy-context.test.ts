import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { agyContextForWorkspace, LEDGER_FRESH_MS, transcriptFill } from "../pane-context.ts";
import { contextPercent } from "../web/src/logic.ts";

const dir = mkdtempSync(join(tmpdir(), "empi-agyctx-"));
const savedEnv = { ledger: process.env.EM_AGY_CONTEXT, agyDir: process.env.AGY_DIR };
afterEach(() => {
  delete process.env.EM_AGY_CONTEXT;
  delete process.env.AGY_DIR;
});
afterAll(() => {
  if (savedEnv.ledger === undefined) delete process.env.EM_AGY_CONTEXT;
  else process.env.EM_AGY_CONTEXT = savedEnv.ledger;
  if (savedEnv.agyDir === undefined) delete process.env.AGY_DIR;
  else process.env.AGY_DIR = savedEnv.agyDir;
  rmSync(dir, { recursive: true, force: true });
});

const NOW = 2_000_000_000_000;
let n = 0;
/** A ledger with these lines at a private path, so every test gets its own memo key. */
const ledger = (...lines: string[]) => {
  const file = join(dir, `ledger-${n++}.jsonl`);
  writeFileSync(file, lines.join("\n") + "\n");
  process.env.EM_AGY_CONTEXT = file;
  return file;
};
// The nine documented fields, in order, as the recorder emits them.
// used_percentage is the payload's own fill (prompt only: total_input/window); the badge adds output on top.
const line = (over: object = {}) => JSON.stringify({ ts: NOW - 1000, workspace: "/w/one", conversation_id: null, agent_state: "idle", model: "Gemini 4 Hydrogen (High)", used_percentage: 37, window: 1048576, total_input: 388000, total_output: 4200, ...over });

describe("agy ledger reader", () => {
  test("a fresh line gives the pane context, and the badge percent matches used_percentage", () => {
    ledger(line());
    const ctx = agyContextForWorkspace("/w/one", NOW);
    expect(ctx).toEqual({ tokens: 392200, window: 1048576, model: "Gemini 4 Hydrogen (High)", provider: null, last: { input: 388000, output: 4200, cache: 0 } });
    const pct = contextPercent(ctx!);
    expect(pct).not.toBeNull();
    expect(Math.abs(pct! - 37)).toBeLessThan(1); // (388000+4200)/1048576 = 37.4%, agy's own field says 37
  });

  test("a null window falls back to Gemini's 1M", () => {
    ledger(line({ window: null }));
    expect(agyContextForWorkspace("/w/one", NOW)?.window).toBe(1048576);
  });

  test("a line older than LEDGER_FRESH_MS is not the pane's fill", () => {
    ledger(line({ ts: NOW - LEDGER_FRESH_MS - 1 }));
    expect(agyContextForWorkspace("/w/one", NOW)).toBeNull();
    ledger(line({ ts: NOW - LEDGER_FRESH_MS + 1000 }));
    expect(agyContextForWorkspace("/w/one", NOW)?.tokens).toBe(392200);
  });

  test("lines from another workspace are ignored", () => {
    ledger(line({ workspace: "/w/two" }));
    expect(agyContextForWorkspace("/w/one", NOW)).toBeNull();
  });

  test("a malformed newest line is skipped, the next readable one decides", () => {
    ledger(line(), "{broken json", "");
    expect(agyContextForWorkspace("/w/one", NOW)?.tokens).toBe(392200);
  });

  test("the newest line for the workspace wins over an older fresh one", () => {
    ledger(line(), line({ total_input: 10, total_output: 5 }));
    expect(agyContextForWorkspace("/w/one", NOW)).toEqual({ tokens: 15, window: 1048576, model: "Gemini 4 Hydrogen (High)", provider: null, last: { input: 10, output: 5, cache: 0 } });
  });

  test("the newest line decides even when stale, and the read is memoized for ten seconds", () => {
    const file = ledger(line());
    expect(agyContextForWorkspace("/w/one", NOW)?.tokens).toBe(392200);
    writeFileSync(file, line({ total_input: 900000, total_output: 0 }) + "\n", { flag: "a" });
    expect(agyContextForWorkspace("/w/one", NOW)?.tokens).toBe(392200); // inside MEMO_MS: not re-read
    expect(agyContextForWorkspace("/w/one", NOW + 11_000)?.tokens).toBe(900000);
    writeFileSync(file, line({ ts: NOW - LEDGER_FRESH_MS - 1 }) + "\n", { flag: "a" });
    expect(agyContextForWorkspace("/w/one", NOW + 22_000)).toBeNull(); // a stale newest line stops the fill, it does not fall back to older ones
  });

  test("no ledger file at all gives null, not an error", () => {
    process.env.EM_AGY_CONTEXT = join(dir, "absent.jsonl");
    expect(agyContextForWorkspace("/w/one", NOW)).toBeNull();
  });
});

// --- transcript fallback ----------------------------------------------------

const UUID = "c223d8b6-942c-43f0-8b7b-e2dca5ebaeed";
/** A fake AGY_DIR: last_conversations map, optional presence lock, optional transcript. */
const agyRoot = (opts: { map?: Record<string, unknown>; lock?: boolean; transcript?: string[] } = {}) => {
  const root = join(dir, `agy-${n++}`);
  mkdirSync(join(root, "cache"), { recursive: true });
  mkdirSync(join(root, "presence"), { recursive: true });
  writeFileSync(join(root, "cache", "last_conversations.json"), JSON.stringify(opts.map ?? { "/w/one": UUID }));
  if (opts.lock !== false) writeFileSync(join(root, "presence", `${UUID}.lock`), "");
  if (opts.transcript) {
    const logs = join(root, "brain", UUID, ".system_generated", "logs");
    mkdirSync(logs, { recursive: true });
    writeFileSync(join(logs, "transcript.jsonl"), opts.transcript.join("\n") + "\n");
  }
  process.env.AGY_DIR = root;
  return root;
};
const planner = (over: object = {}) => JSON.stringify({ type: "PLANNER_RESPONSE", model: "gemini-3-pro", input_tokens: 40000, output_tokens: 900, cache_read_tokens: 60000, ...over });

describe("agy transcript fallback", () => {
  test("the last PLANNER_RESPONSE gives input + cache read against the 1M window", () => {
    agyRoot({ transcript: [planner(), JSON.stringify({ type: "USER_INPUT" }), planner({ input_tokens: 100, cache_read_tokens: 50, model: "gemini-3-flash" })] });
    expect(transcriptFill("/w/one")).toEqual({ tokens: 150, window: 1048576, model: "gemini-3-flash", provider: null, last: { input: 100, output: 900, cache: 50 } });
  });

  test("a missing presence lock means the conversation id is not trusted", () => {
    agyRoot({ lock: false, transcript: [planner()] });
    expect(transcriptFill("/w/one")).toBeNull();
  });

  test("no map entry, no transcript, or no planner response gives null", () => {
    agyRoot({ map: { "/w/other": UUID }, transcript: [planner()] });
    expect(transcriptFill("/w/one")).toBeNull();
    agyRoot({}); // map + lock, no transcript file
    expect(transcriptFill("/w/one")).toBeNull();
    agyRoot({ transcript: [JSON.stringify({ type: "TOOL_CALL" }), "{broken"] });
    expect(transcriptFill("/w/one")).toBeNull();
  });

  test("a planner response with no measured prompt gives null, not 0%", () => {
    agyRoot({ transcript: [planner({ input_tokens: 0, cache_read_tokens: 0 })] });
    expect(transcriptFill("/w/one")).toBeNull();
  });

  test("an empty agy dir gives null and prints nothing", () => {
    process.env.AGY_DIR = join(dir, "no-such-agy-dir");
    const printed: string[] = [];
    const orig = { log: console.log, warn: console.warn, error: console.error };
    console.log = console.warn = console.error = (...a: unknown[]) => printed.push(a.join(" "));
    try {
      expect(transcriptFill("/w/one")).toBeNull();
    } finally {
      Object.assign(console, orig);
    }
    expect(printed).toEqual([]);
  });
});

// Read-only smoke against the real recorder ledger on this host; never writes it.
const realLedger = join(homedir(), ".cache", "em-pi", "agy-context.jsonl");
test.skipIf(!existsSync(realLedger))("the real ledger parses and yields a sane context or null", () => {
  const ctx = agyContextForWorkspace("/home/travis/Develop/em-pi", Date.now());
  if (ctx) {
    expect(Number.isFinite(ctx.tokens) && ctx.tokens >= 0).toBe(true);
    expect(ctx.window).toBeGreaterThan(0);
    expect(ctx.provider).toBeNull();
  }
});
