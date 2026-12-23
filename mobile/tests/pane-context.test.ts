import { Database } from "bun:sqlite";
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextOfFile, contextWindows, contextIn, readTail } from "../pane-context.ts";
import { accountSummary, cardContext, contextLabel, contextPercent, contextTone, shortModel, systemParts } from "../web/src/logic.ts";

const dir = mkdtempSync(join(tmpdir(), "empi-ctx-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const jl = (...o: object[]) => o.map((x) => JSON.stringify(x)).join("\n");
const ompReply = (input: number, cacheRead: number, cacheWrite: number, model = "claude-sonnet-5") => ({ type: "message", message: { role: "assistant", model, usage: { input, output: 900, cacheRead, cacheWrite } } });
const user = { type: "message", message: { role: "user", content: "hi" } };

describe("model names", () => {
  test("the phone shows a model without its provider", () => {
    expect(shortModel("anthropic/claude-sonnet-5-5")).toBe("sonnet-5-5");
    expect(shortModel("alibaba-token-plan/qwen3.8-max")).toBe("qwen3.8-max");
    expect(shortModel("sonnet")).toBe("sonnet");
  });
});

describe("context of the last reply", () => {
  test("omp: prompt size is uncached + cache read + cache written, output not counted, from the last reply", () => {
    const tail = jl(ompReply(1, 100, 10), user, ompReply(2, 167119, 893), user);
    expect(contextIn(tail, "omp")).toEqual({ tokens: 168014, model: "claude-sonnet-5", provider: null, last: { input: 2, output: 900, cache: 168012 } });
  });

  test("a reply with no usage (aborted) falls back to the one before it", () => {
    const tail = jl(ompReply(1, 50, 5), { type: "message", message: { role: "assistant", model: "x", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } } });
    expect(contextIn(tail, "omp")?.tokens).toBe(56);
  });

  test("a compaction after the last reply means the size is not known yet; one before it does not matter", () => {
    expect(contextIn(jl(ompReply(1, 9000, 0), { type: "compaction", summary: "s" }, user), "omp")).toBeNull();
    expect(contextIn(jl({ type: "compaction" }, ompReply(1, 700, 0)), "omp")?.tokens).toBe(701);
  });

  test("the model the pane switched to after its last reply is the one shown", () => {
    const tail = jl(ompReply(1, 700, 0), { type: "model_change", model: "alibaba-token-plan/qwen3.8-max" }, user);
    expect(contextIn(tail, "omp")?.model).toBe("alibaba-token-plan/qwen3.8-max");
    // Two switches: the newest (nearest the end) wins, not the one the last reply used.
    const twice = jl(ompReply(1, 700, 0, "anthropic/claude-haiku-4-5"), { type: "model_change", model: "anthropic/claude-opus-5-5" }, user, { type: "model_change", model: "alibaba-token-plan/qwen3.8-max" });
    expect(contextIn(twice, "omp")?.model).toBe("alibaba-token-plan/qwen3.8-max");
    // No switch in the window: the reply's own model.
    expect(contextIn(jl(ompReply(1, 700, 0, "anthropic/claude-sonnet-5-5")), "omp")?.model).toBe("anthropic/claude-sonnet-5-5");
  });

  test("the provider comes from the switch, else from the reply", () => {
    const switched = jl(ompReply(1, 700, 0), { type: "model_change", model: "alibaba-token-plan/qwen3.8-max" }, user);
    expect(contextIn(switched, "omp")?.provider).toBe("alibaba-token-plan");
    const reply = { type: "message", message: { role: "assistant", model: "qwen3.8-max", provider: "alibaba-token-plan", usage: { input: 1, output: 9, cacheRead: 700, cacheWrite: 0 } } };
    expect(contextIn(jl(reply), "omp")?.provider).toBe("alibaba-token-plan");
    expect(contextIn(jl(ompReply(1, 700, 0)), "omp")?.provider).toBeNull();
  });

  test("a message that merely mentions compaction is not one", () => {
    const talk = { type: "message", message: { role: "assistant", model: "m", content: [{ type: "text", text: 'a "compaction" and compact_boundary' }], usage: { input: 5, cacheRead: 5, cacheWrite: 0 } } };
    expect(contextIn(jl(talk), "omp")?.tokens).toBe(10);
  });

  test("Claude Code: input + cache read + cache creation, skipping a side chain, and its compact boundary resets", () => {
    const reply = (i: number, r: number, c: number, side = false) => ({ type: "assistant", isSidechain: side, message: { role: "assistant", model: "claude-opus-5-5", usage: { input_tokens: i, cache_read_input_tokens: r, cache_creation_input_tokens: c, output_tokens: 4 } } });
    expect(contextIn(jl(reply(2, 11273, 35652), reply(9, 999999, 0, true)), "claude")).toEqual({ tokens: 46927, model: "claude-opus-5-5", provider: null, last: { input: 2, output: 4, cache: 46925 } });
    expect(contextIn(jl(reply(1, 1, 1), { type: "system", subtype: "compact_boundary" }), "claude")).toBeNull();
  });

  test("an empty log, or one with only prompts, has no context", () => {
    expect(contextIn("", "omp")).toBeNull();
    expect(contextIn(jl(user, user), "claude")).toBeNull();
    expect(contextIn("not json \"usage\"\n{broken \"usage\"", "omp")).toBeNull();
  });
});

describe("reading the end of a log", () => {
  test("drops the cut first line of a long file and keeps all of a short one", () => {
    const f = join(dir, "log.jsonl");
    writeFileSync(f, "aaaa\nbbbb\ncccc\n");
    expect(readTail(f, 7)).toBe("cccc\n");
    expect(readTail(f, 1000)).toBe("aaaa\nbbbb\ncccc\n");
  });
});

describe("model windows", () => {
  const make = (rows: object[][]) => {
    const file = join(dir, `models-${Math.random()}.db`);
    const db = new Database(file);
    db.run("CREATE TABLE model_cache (provider_id TEXT, models TEXT)");
    for (const r of rows) db.run("INSERT INTO model_cache VALUES ('p', ?)", [JSON.stringify(r)]);
    db.close();
    return file;
  };
  let now = 1_000_000_000_000;
  const read = (file: string) => contextWindows(file, (now += 3_600_000));

  test("reads each model's window, matching names however the agent spells them, and keeps the larger of two", () => {
    const w = read(make([[{ id: "claude-sonnet-4-6", contextWindow: 200000 }, { id: "gpt-x", contextWindow: 128000 }, { id: "no-window" }], [{ id: "claude-sonnet-4-6", contextWindow: 1000000 }]]));
    expect(w.get("claude-sonnet-4-6")).toBe(1000000);
    expect(w.get("gpt-x")).toBe(128000);
    expect(w.has("no-window")).toBe(false);
  });

  test("a missing or unreadable catalogue gives no windows rather than an error", () => {
    expect(read(join(dir, "absent.db")).size).toBe(0);
    const bad = join(dir, "bad.db");
    writeFileSync(bad, "not a database");
    expect(read(bad).size).toBe(0);
  });
});

// After the window tests: reading a log fills contextWindows' cache with the real clock, which the tests' earlier fake clock would never expire.
describe("context from a log file", () => {
  const log = (name: string, ...o: object[]) => {
    const f = join(dir, name);
    writeFileSync(f, jl(...o));
    return f;
  };

  test("reads the file's last reply, and re-reads only after ten seconds", () => {
    const f = log("memo.jsonl", ompReply(1, 100, 0));
    expect(contextOfFile(f, "omp", 1_000)?.tokens).toBe(101);
    writeFileSync(f, jl(ompReply(1, 900, 0)));
    expect(contextOfFile(f, "omp", 5_000)?.tokens).toBe(101); // the pane list polls every few seconds: the log is not re-read each time
    expect(contextOfFile(f, "omp", 12_000)?.tokens).toBe(901);
  });

  test("a log that is gone or holds no reply has no context, and says nothing about the window it cannot know", () => {
    expect(contextOfFile(join(dir, "missing.jsonl"), "omp", 1)).toBeNull();
    expect(contextOfFile(log("noreply.jsonl", user), "omp", 1)).toBeNull();
    expect(contextOfFile(log("claude.jsonl", { type: "assistant", message: { role: "assistant", model: "claude-opus-5-5", usage: { input_tokens: 7, cache_read_input_tokens: 3 } } }), "claude", 1)).toEqual({ tokens: 10, window: null, model: "claude-opus-5-5", provider: null, last: { input: 7, output: 0, cache: 3 } });
  });
});

describe("what a pane card says", () => {
  test("a percent and a tone when the window is known, nothing when it is not", () => {
    expect(cardContext({ tokens: 250000, window: 1000000 })).toEqual({ text: "context 25%", tone: "ok" });
    expect(cardContext({ tokens: 5000, window: 1000000 })).toEqual({ text: "context 0.5%", tone: "ok" });
    expect(cardContext({ tokens: 750000, window: 1000000 })).toEqual({ text: "context 75%", tone: "warn" });
    expect(cardContext({ tokens: 950000, window: 1000000 })).toEqual({ text: "context 95%", tone: "bad" });
    expect(cardContext({ tokens: 5, window: null })).toEqual({ text: "context 5", tone: "ok" }); // Claude Code: no window to measure against
    expect(cardContext({ tokens: 182000, window: null })).toEqual({ text: "context 182K", tone: "ok" });
    expect(cardContext({ tokens: 200000, window: null })).toEqual({ text: "context 200K", tone: "warn" });
    expect(cardContext(null)).toBeNull();
    expect(cardContext(undefined)).toBeNull();
  });
});

describe("what the phone shows", () => {
  test("percent, label and tone, with and without a window", () => {
    expect(contextPercent({ tokens: 250000, window: 1000000 })).toBe(25);
    expect(contextPercent({ tokens: 300000, window: 200000 })).toBe(100);
    expect(contextPercent({ tokens: 5, window: null })).toBeNull();
    expect(contextLabel({ tokens: 142000, window: 1000000 })).toBe("142K of 1M \u00b7 14%");
    expect(contextLabel({ tokens: 5000, window: 1000000 })).toBe("5K of 1M \u00b7 0.5%");
    expect(contextLabel({ tokens: 46927, window: null })).toBe("46.9K"); // no window: tokens only
    expect([69.9, 70, 89.9, 90].map(contextTone)).toEqual(["ok", "warn", "warn", "bad"]);
  });
});

describe("the collapsed account strip", () => {
  const win = (key: string, remaining: number) => ({ key, remaining });
  const base = { agent: "omp", provider: "anthropic", account: "me@x.io", windows: [win("5h", 97), win("7d", 64)] };

  test("who, the quota windows and the context, each with its own tone", () => {
    expect(accountSummary({ ...base, context: { tokens: 226000, window: 1000000 } })).toEqual({
      who: "omp \u00b7 anthropic \u00b7 me@x.io",
      parts: [{ text: "5h 97%", tone: "ok" }, { text: "7d 64%", tone: "ok" }, { text: "context 23%", tone: "ok" }],
    });
    const low = accountSummary({ ...base, windows: [win("5h", 12), win("7d", 3.2)], context: { tokens: 800000, window: 1000000 } });
    expect(low.parts.map((p) => p.tone)).toEqual(["bad", "bad", "warn"]);
    expect(low.parts[1]!.text).toBe("7d 3.2%");
  });
  test("a window running low says when it resets; a healthy one, or one with no reset time, does not", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    const at = (min: number) => now / 1000 + min * 60;
    const s = accountSummary({ ...base, windows: [{ ...win("5h", 12), resetsAt: at(130) }, { ...win("7d", 64), resetsAt: at(3000) }] }, now);
    expect(s.parts.map((p) => p.text)).toEqual(["5h 12% (resets in 2h 10m)", "7d 64%"]);
    expect(accountSummary({ ...base, windows: [{ ...win("5h", 30), resetsAt: null }, win("7d", 2)] }, now).parts.map((p) => p.text)).toEqual(["5h 30%", "7d 2.0%"]);
  });
  test("an account that is not known says so, in a warning tone, instead of showing nothing", () => {
    expect(accountSummary({ agent: "omp", provider: null, account: null, windows: [], candidates: [{}, {}] }).parts).toEqual([{ text: "account not known", tone: "warn" }]);
    expect(accountSummary({ agent: "omp", provider: null, account: null, windows: [], canDetect: true }).parts[0]!.text).toBe("account not known");
  });
  test("two compactions in the last hour add a warning; one does not", () => {
    expect(accountSummary({ ...base, compactions: { lastHour: 3 } }).parts.at(-1)).toEqual({ text: "compacted 3\u00d7 in 1h", tone: "warn" });
    expect(accountSummary({ ...base, compactions: { lastHour: 1 } }).parts.map((p) => p.text)).toEqual(["5h 97%", "7d 64%"]);
  });
  test("an agent whose context window is unknown shows its size alone; one without a context shows none", () => {
    expect(accountSummary({ agent: "claude", provider: null, account: "Claude", windows: [], context: { tokens: 150000, window: null } }).parts).toEqual([{ text: "context 150K", tone: "ok" }]);
    expect(accountSummary({ agent: "agy", provider: null, account: "agy", windows: [win("5h", 80)] }).parts).toEqual([{ text: "5h 80%", tone: "ok" }]);
  });
});

describe("the host strip's closed line", () => {
  const GB = 1024 ** 3;
  const host = { battery: { percent: 18, status: "Discharging", minutesLeft: 40 }, cpu: { percent: 20, cores: 16, load1: 1 }, memory: { totalBytes: 32 * GB, usedBytes: 29 * GB, swapUsedBytes: 0 }, disk: { path: "/", totalBytes: 1000 * GB, freeBytes: 54.5 * GB } };

  test("one figure each, amber or red by what is low: a discharging battery, used RAM, free disk", () => {
    expect(systemParts(host).map((p) => [p.text, p.tone])).toEqual([["battery 18%", "warn"], ["CPU 20%", "ok"], ["RAM 91%", "bad"], ["disk 54.5 GB free", "bad"]]);
  });
  test("a battery that is charging never reads low, and a host without a part leaves it out", () => {
    expect(systemParts({ ...host, battery: { percent: 5, status: "Charging", minutesLeft: null }, cpu: null, memory: null, disk: null })).toEqual([{ key: "battery", text: "battery 5%", tone: "ok" }]);
    expect(systemParts({ battery: null, cpu: null, memory: null, disk: null })).toEqual([]);
  });
});
