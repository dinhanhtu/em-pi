import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { routineSpend } from "../routine-spend.ts";

const A = "0199aaaa-1111-7000-8000-000000000001";
const B = "0199bbbb-2222-7000-8000-000000000002";
const NOW = Date.parse("2026-12-08T12:00:00");
const DAY = 86_400_000;

function rig() {
  const dir = mkdtempSync(join(tmpdir(), "rspend-"));
  const db = join(dir, "stats.db");
  const c = new Database(db);
  c.run("CREATE TABLE messages (session_file TEXT, timestamp INTEGER, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, cost_total REAL, stop_reason TEXT)");
  const ins = (file: string, ts: number, cost: number) => c.run("INSERT INTO messages VALUES (?, ?, 10, 20, 30, 40, ?, 'stop')", [file, ts, cost]);
  ins(`/s/--p--/2026-12-08T10-00-00_${A}.jsonl`, NOW - 1000, 1.5);
  ins(`/s/--p--/2026-12-08T10-00-00_${A}/0-Task.jsonl`, NOW - 2000, 0.5); // a sub-agent of the same session
  ins(`/s/--p--/2026-12-01T10-00-00_${A}.jsonl`, NOW - 7 * DAY - 5000, 9); // before the 7-day range
  ins(`/s/--p--/2026-12-08T09-00-00_${"0199dddd-4444-7000-8000-000000000004"}.jsonl`, NOW - 500, 7); // your own session
  const ledger = join(dir, "ledger.jsonl");
  writeFileSync(ledger, [{ at: NOW - 3000, session: B, input: 100, output: 50, cache: 0, cost: 0 }, { at: 0, session: B, input: 0, output: 0 }, { at: NOW - 9 * DAY, session: B, input: 1, output: 1 }].map((e) => JSON.stringify(e)).join("\n"));
  return { db, ledger, map: new Map([[A, "em-pi-features"], [B, "koufu-daily-tasks"]]) };
}

describe("what each routine spent", () => {
  test("sums a routine's omp sessions with sub-agents inside the range, leaves your own sessions out, and adds ledger calls", () => {
    const { db, ledger, map } = rig();
    expect(routineSpend("7d", map, db, ledger, NOW)).toEqual([
      { routine: "em-pi-features", requests: 2, cost: 2, tokens: 200 },
      { routine: "koufu-daily-tasks", requests: 1, cost: 0, tokens: 150 },
    ]);
  });

  test("the range cuts what is counted, and no stats or ledger gives an empty list", () => {
    const { db, ledger, map } = rig();
    expect(routineSpend("all", map, db, ledger, NOW).find((r) => r.routine === "em-pi-features")?.cost).toBe(11);
    expect(routineSpend("7d", map, join(tmpdir(), "no-stats.db"), join(tmpdir(), "no-ledger"), NOW)).toEqual([]);
  });
});
