import { afterEach, describe, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agyCompactions, parseClaudeLine, parseOmpLine, summarize, type CompactionEvent } from "../compaction-parse.ts";
import { compactionsOf } from "../pane-compactions.ts";
import { readEvents, scanFile, updateLog, type Sources } from "../compaction-scan.ts";

const omp = (id: string, ts: string, before: number, after: number | null, method = "remote") =>
  JSON.stringify({ type: "compaction", id, timestamp: ts, tokensBefore: before, ...(after === null ? {} : { tokensAfter: after }), method, summary: "long" });

describe("reading one compaction line", () => {
  test("omp: both counts and a time are needed", () => {
    const e = parseOmpLine(omp("a1", "2026-12-01T10:00:00Z", 100000, 60000, "snapcompact"), "sess", "em-pi");
    expect(e).toMatchObject({ id: "omp:sess:a1", agent: "omp", kind: "snapcompact", project: "em-pi", before: 100000, after: 60000 });
    expect(parseOmpLine(omp("a2", "2026-12-01T10:00:00Z", 100000, null), "sess", "p")).toBeNull();
    expect(parseOmpLine(omp("a3", "2026-12-01T10:00:00Z", 0, 0), "sess", "p")).toBeNull();
  });
  test("omp: a message that quotes the marker is not a compaction", () => {
    const quoted = JSON.stringify({ type: "message", text: 'the entry {"type":"compaction"} was written' });
    expect(parseOmpLine(quoted, "s", "p")).toBeNull();
  });
  test("claude: the boundary's counts and trigger", () => {
    const line = JSON.stringify({ type: "system", subtype: "compact_boundary", uuid: "u1", timestamp: "2026-12-01T10:00:00Z", cwd: "/x/proj", compactMetadata: { trigger: "manual", preTokens: 30441, postTokens: 13713 } });
    expect(parseClaudeLine(line, "s")).toMatchObject({ id: "claude:u1", kind: "manual", project: "proj", before: 30441, after: 13713 });
    expect(parseClaudeLine(line.replace("13713", '"x"'), "s")).toBeNull();
  });
});

const row = (ts: number, pct: number, window = 1000000, workspace = "/w/a") => JSON.stringify({ ts, workspace, used_percentage: pct, window });

describe("agy drops", () => {
  test("a fall to a summary-sized level is a compaction; a fall to 0, a slow fall and the sign-in rows are not", () => {
    const events = agyCompactions([
      row(1000, 0, 0), // signing in
      row(2000, 60),
      row(3000, 8), // compaction: 60% -> 8%
      row(4000, 40),
      row(5000, 0), // new conversation
      row(6000, 50),
      row(200_000, 5), // the next render came minutes later: not one step
      "garbage",
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ agent: "agy", before: 600000, after: 80000, project: "a" });
  });
  test("workspaces are followed separately", () => {
    const events = agyCompactions([row(1000, 50, 1000000, "/w/a"), row(1500, 5, 1000000, "/w/b"), row(2000, 9, 1000000, "/w/a")]);
    expect(events.map((e) => e.project)).toEqual(["a"]);
  });
});

const ev = (n: number, ts: number, before: number, after: number, kind = "remote", session = "s1"): CompactionEvent => ({ id: `e${n}`, ts, agent: "omp", kind, project: "p", session, before, after });
const MIN = 60_000;

describe("the report", () => {
  const now = 100 * 86_400_000;
  test("the middle freed share, no-gain count, and the gap measured back past the window", () => {
    const s = summarize([ev(0, now - 20 * 86_400_000, 100, 50), ev(1, now - MIN * 60, 100, 40), ev(2, now - MIN * 30, 100, 100), ev(3, now - MIN * 10, 100, 90, "soft", "s2")], 7, now);
    expect(s.total).toBe(3);
    const remote = s.kinds.find((k) => k.kind === "remote")!;
    expect(remote).toMatchObject({ count: 2, noGain: 1, freedPct: 30, freed: 60 }); // 60% and 0% freed: middle 30
    // the first in the window lasted 20 days since the one before it; the second 30 minutes
    expect(remote.medianGapMin).toBe((20 * 1440 - 60 + 30) / 2);
    expect(s.kinds.find((k) => k.kind === "soft")!.medianGapMin).toBeNull();
    expect(s.recent[0]!.id).toBe("e3");
  });
});

describe("the scan", () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
  const tmp = (): string => (dirs.push(mkdtempSync(join(tmpdir(), "compaction-"))), dirs.at(-1)!);

  test("lines that straddle a chunk are found whole, and a half-written last line waits", async () => {
    const dir = tmp();
    const f = join(dir, "s.jsonl");
    const a = omp("a1", "2026-12-01T10:00:00Z", 1000, 500);
    const filler = JSON.stringify({ type: "message", text: "x".repeat(200) });
    writeFileSync(f, `${filler}\n${a}\n${filler}\n${omp("a2", "2026-12-01T11:00:00Z", 1000, 400)}`); // no newline at the end yet
    const seen: string[] = [];
    const next = await scanFile(f, 0, '"type":"compaction"', (l) => seen.push(l), 64);
    expect(seen).toEqual([a]);
    appendFileSync(f, "\n");
    const rest: string[] = [];
    await scanFile(f, next, '"type":"compaction"', (l) => rest.push(l), 64);
    expect(rest).toHaveLength(1);
    expect(rest[0]).toContain('"a2"');
  });

  test("each pass logs only what is new, and a rewritten shorter file is read again", async () => {
    const dir = tmp();
    const s: Sources = { dir: join(dir, "log"), omp: join(dir, "omp"), claude: join(dir, "claude"), agy: join(dir, "none.jsonl") };
    mkdirSync(join(s.omp, "-proj"), { recursive: true });
    const f = join(s.omp, "-proj", "2026-12-01T10-00-00-000Z_019fcc2a-e1cf-7000-a96d-a06534430ff0.jsonl");
    writeFileSync(f, `${JSON.stringify({ type: "session", id: "019fcc2a-e1cf-7000-a96d-a06534430ff0", cwd: "/x/proj" })}\n${omp("a1", "2026-12-01T10:00:00Z", 1000, 500)}\n`);
    const now = Date.parse("2026-12-02T00:00:00Z");
    expect(await updateLog(s, now)).toBe(1);
    expect(await updateLog(s, now)).toBe(0);
    appendFileSync(f, `${omp("a2", "2026-12-01T12:00:00Z", 2000, 800)}\n`);
    expect(await updateLog(s, now)).toBe(1);
    expect(readEvents(s).map((e) => [e.project, e.before, e.after])).toEqual([["proj", 1000, 500], ["proj", 2000, 800]]);
    writeFileSync(f, `${omp("b1", "2026-12-01T13:00:00Z", 3000, 900)}\n`); // shorter than before
    expect(await updateLog(s, now)).toBe(1);
    expect(readEvents(s)).toHaveLength(3);
  });
});

describe("one pane's compactions", () => {
  const now = Date.parse("2026-12-23T12:00:00Z");
  const ev = (id: string, agoMin: number, session = "mine", agent: CompactionEvent["agent"] = "omp"): CompactionEvent =>
    ({ id, ts: now - agoMin * 60_000, agent, kind: "remote", project: "p", session, before: 100, after: 50 });
  test("counts this session's compactions in the hour and the day, and when the latest was", () => {
    const r = compactionsOf([ev("a", 10), ev("b", 50), ev("c", 90), ev("d", 30 * 60)], "mine", now);
    expect(r).toEqual({ lastHour: 2, last24h: 3, lastAt: now - 10 * 60_000 });
  });
  test("another session's, another agent's and older ones do not count; none at all is null", () => {
    expect(compactionsOf([ev("a", 5, "other"), ev("b", 5, "mine", "claude"), ev("c", 25 * 60)], "mine", now)).toBeNull();
  });
});
