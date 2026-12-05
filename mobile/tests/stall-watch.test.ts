import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STALL_MS, StallWatch, quietFor, stalledPayload, type Quiet } from "../stall-watch.ts";

const MIN = 60_000;
const q = (paneId: string, mtime: number, quietMs = 20 * MIN): Quiet => ({ paneId, project: "em-pi", quietMs, mtime });

describe("StallWatch", () => {
  const run = (rounds: Quiet[][], wanted = () => true) => {
    const sent: string[] = [];
    let i = 0;
    const w = new StallWatch(async (p) => (sent.push(`${p.paneId}|${p.kind}|${p.title}`), 1), wanted, async () => rounds[Math.min(i++, rounds.length - 1)]!, () => 0);
    return { sent, check: () => w.check() };
  };

  test("tells once per stretch of quiet, not every minute", async () => {
    const r = run([[q("%1", 100)], [q("%1", 100)], [q("%1", 100)]]);
    expect([await r.check(), await r.check(), await r.check()]).toEqual([1, 0, 0]);
    expect(r.sent).toEqual(["%1|stalled|em-pi · omp quiet for 20 min"]);
  });
  test("a pane that spoke and went quiet again is news again; one that is still quiet at a new write is too", async () => {
    const r = run([[q("%1", 100)], [], [q("%1", 100)], [q("%1", 500)]]);
    expect([await r.check(), await r.check(), await r.check(), await r.check()]).toEqual([1, 0, 1, 1]);
  });
  test("each pane is told on its own", async () => {
    const r = run([[q("%1", 1), q("%2", 2)], [q("%1", 1), q("%2", 2), q("%3", 3)]]);
    expect([await r.check(), await r.check()]).toEqual([2, 1]);
  });
  test("nothing is read or sent while no device asked for it", async () => {
    let gathered = 0;
    const sent: unknown[] = [];
    const w = new StallWatch(async (p) => (sent.push(p), 1), () => false, async () => (gathered++, [q("%1", 1)]));
    expect(await w.check()).toBe(0);
    expect([gathered, sent.length]).toEqual([0, 0]);
  });
  test("the push opens the pane and is of the stalled kind, so a device's own choice applies", () => {
    expect(stalledPayload(q("%9", 1, 17 * MIN))).toMatchObject({ paneId: "%9", kind: "stalled", tag: "stalled-%9", title: "em-pi · omp quiet for 17 min" });
  });
});

describe("quietFor", () => {
  const dir = mkdtempSync(join(tmpdir(), "stall-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const msg = (role: string, stop?: string) => JSON.stringify({ type: "message", id: "i", parentId: null, timestamp: "2026-12-05T10:00:00.000Z", message: { role, content: [], ...(stop ? { stopReason: stop } : {}) } });
  const log = (name: string, lines: string[], agoMs: number, now: number) => {
    const f = join(dir, name);
    writeFileSync(f, lines.join("\n") + "\n");
    utimesSync(f, (now - agoMs) / 1000, (now - agoMs) / 1000);
    return f;
  };
  const now = Date.now();

  test("a run that is mid-turn and quiet for the limit or more is stalled, by how long", () => {
    const f = log("a.jsonl", [msg("user"), msg("assistant", "toolUse"), msg("toolResult")], 20 * MIN, now);
    expect(quietFor(f, now)).toBeGreaterThanOrEqual(20 * MIN);
    expect(quietFor(log("b.jsonl", [msg("user"), msg("toolResult")], STALL_MS, now), now)).not.toBeNull();
  });
  test("one quiet for less, one that has finished, and a missing log are not", () => {
    expect(quietFor(log("c.jsonl", [msg("user"), msg("toolResult")], 5 * MIN, now), now)).toBeNull();
    expect(quietFor(log("d.jsonl", [msg("user"), msg("assistant", "stop")], 3 * 60 * MIN, now), now)).toBeNull();
    expect(quietFor(join(dir, "gone.jsonl"), now)).toBeNull();
  });
  test("a run quiet for over half an hour still counts, though the pane list treats it as a leftover of a crash", () => {
    expect(quietFor(log("e.jsonl", [msg("user"), msg("toolResult")], 45 * MIN, now), now)).toBeGreaterThanOrEqual(45 * MIN);
  });
});
