import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSessionIds, runUsage } from "../routine-usage.ts";
import { usageLine } from "../web/src/runUsage.ts";

const A = "0199aaaa-1111-7000-8000-000000000001";
const B = "0199bbbb-2222-7000-8000-000000000002";
const none = join(tmpdir(), "no-such-ledger.jsonl");
const T = Date.parse("2026-12-08T10:00:00Z");

function stats(): string {
  const file = join(mkdtempSync(join(tmpdir(), "ru-")), "stats.db");
  const db = new Database(file);
  db.run("CREATE TABLE messages (id INTEGER PRIMARY KEY, session_file TEXT, timestamp INTEGER, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, cost_total REAL)");
  const add = (f: string, ts: number, i: number, o: number, c: number, cost: number) => db.run("INSERT INTO messages (session_file, timestamp, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_total) VALUES (?,?,?,?,?,?,?)", [f, ts, i, o, c, 0, cost]);
  const main = `/s/-p/2026-12-08T09-00-00-000Z_${A}.jsonl`;
  add(main, T - 3_600_000, 1000, 100, 5000, 9); // an earlier run of the same shared session
  add(main, T + 60_000, 200, 50, 4000, 1.5); // inside the run
  add(`/s/-p/2026-12-08T09-00-00-000Z_${A}/sub-agent.jsonl`, T + 120_000, 30, 20, 100, 0.25); // a sub-agent of it
  add(`/s/-p/2026-12-08T09-00-00-000Z_${B}.jsonl`, T + 60_000, 7, 7, 7, 99); // another session the run did not use
  add(main, T + 600_000 + 5_000, 1, 1, 1, 0.5); // logged just after the run ended
  add(main, T + 700_000, 5000, 5000, 5000, 50); // a later run
  db.close();
  return file;
}

describe("what a routine run cost", () => {
  test("sums only the run's own window of its sessions, sub-agents included", () => {
    const u = runUsage([A], new Date(T).toISOString(), new Date(T + 600_000).toISOString(), stats(), Date.now(), none);
    expect(u).toEqual({ input: 231, output: 71, cache: 4101, cost: 2.25 });
  });

  test("null when nothing was logged: another agent, no session, no stats file", () => {
    const db = stats();
    expect(runUsage([], new Date(T).toISOString(), null, db)).toBeNull();
    expect(runUsage(["0199cccc-3333-7000-8000-000000000003"], new Date(T).toISOString(), new Date(T + 1000).toISOString(), db)).toBeNull();
    expect(runUsage([A], new Date(T).toISOString(), null, join(tmpdir(), "no-such-stats.db"))).toBeNull();
    expect(runUsage([A], "not a date", null, db)).toBeNull();
  });

  test("agy and claude calls come from the ledger and add to omp's, inside the window and for the run's sessions only", () => {
    const ledger = join(mkdtempSync(join(tmpdir(), "ru-led-")), "agent-usage.jsonl");
    const row = (at: number, session: string, input: number, cost: number) => JSON.stringify({ at, session, agent: "claude", input, output: 10, cache: 100, cost });
    writeFileSync(ledger, [row(T + 1000, B, 500, 0.4), row(T + 2000, B, 100, 0), row(T - 5000, B, 9999, 9), row(T + 1000, A, 7, 7), "{broken"].join("\n"));
    const u = runUsage([B], new Date(T).toISOString(), new Date(T + 600_000).toISOString(), stats(), Date.now(), ledger);
    // B's omp message at T+60s (7, 7, 7, $99) is also inside the window
    expect(u).toEqual({ input: 607, output: 27, cache: 207, cost: 99.4 });
    expect(runUsage([B], new Date(T).toISOString(), new Date(T + 600_000).toISOString(), join(tmpdir(), "no-stats.db"), Date.now(), ledger)).toEqual({ input: 600, output: 20, cache: 200, cost: 0.4 });
  });

  test("agy reports its conversation's totals on every call, so each call counts only what it added; a total that drops starts over", () => {
    const ledger = join(mkdtempSync(join(tmpdir(), "ru-agy-")), "agent-usage.jsonl");
    const row = (at: number, conversation: string, input: number, output: number) => JSON.stringify({ at, session: B, conversation, agent: "agy", input, output, cache: input * 10, cost: 0 });
    writeFileSync(ledger, [row(T + 1000, "c1", 1000, 100), row(T + 2000, "c1", 1500, 160), row(T + 3000, "c1", 1600, 170), row(T + 4000, "c2", 40, 4)].join("\n"));
    const all = runUsage([B], new Date(T).toISOString(), new Date(T + 600_000).toISOString(), join(tmpdir(), "no-stats.db"), Date.now(), ledger);
    expect(all).toEqual({ input: 1640, output: 174, cache: 16400, cost: 0 });
    // a window that starts after the first call still gets only the later calls' own share
    const later = runUsage([B], new Date(T + 1500).toISOString(), new Date(T + 600_000).toISOString(), join(tmpdir(), "no-stats.db"), Date.now(), ledger);
    expect(later?.input).toBe(640);
  });

  test("a run still going counts up to now", () => {
    expect(runUsage([A], new Date(T).toISOString(), null, stats(), T + 90_000, none)?.cost).toBe(1.5);
  });

  test("the session ids come from the run file, once each, and only real ones", () => {
    const dir = mkdtempSync(join(tmpdir(), "ru-state-"));
    mkdirSync(join(dir, "runs", "r"), { recursive: true });
    writeFileSync(join(dir, "runs", "r", "k1.json"), JSON.stringify({ steps: { a: { session: A }, b: { session: A }, c: { session: "nope" }, d: {} } }));
    expect(runSessionIds("r", "k1", dir)).toEqual([A]);
    expect(runSessionIds("r", "missing", dir)).toEqual([]);
    expect(runSessionIds("../x", "k1", dir)).toEqual([]);
  });

  test("the line reads in, out, cache and dollars, and is empty without usage", () => {
    expect(usageLine({ input: 2_100_000, output: 80_000, cache: 45_000_000, cost: 1.4 })).toBe("in 2.1M · out 80K · cache 45M · $1.40");
    expect(usageLine({ input: 10, output: 5, cache: 0, cost: 0 })).toBe("in 10 · out 5");
    expect(usageLine(null)).toBe("");
  });
});
