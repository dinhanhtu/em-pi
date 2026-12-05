import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectKey } from "../detect-account.ts";
import { DetectedStore, KEEP_MS, MAX_KEPT } from "../detected-store.ts";

const dirs: string[] = [];
const store = (): [DetectedStore, string] => {
  const dir = mkdtempSync(join(tmpdir(), "empi-detected-"));
  dirs.push(dir);
  const file = join(dir, "detected-accounts.json");
  return [new DetectedStore(file), file];
};
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
const d = (account: string | null, at: number) => ({ provider: "anthropic", account, at });

describe("DetectedStore", () => {
  test("an answer survives a restart of the dashboard, for as long as the session it was asked in", () => {
    const [a, file] = store();
    a.set("/logs/s1.jsonl", d("me@x.io (Org)", 1000), 1000);
    const again = new DetectedStore(file);
    expect(again.get("/logs/s1.jsonl", 1000 + 3 * 3600_000)).toEqual(d("me@x.io (Org)", 1000)); // hours later: still there
    expect(again.get("/logs/other.jsonl", 2000)).toBeNull(); // another session is another key
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });
  test("it expires after a week, and asking again replaces the answer", () => {
    const [s] = store();
    s.set("k", d("old@x.io", 0), 0);
    expect(s.get("k", KEEP_MS - 1)?.account).toBe("old@x.io");
    expect(s.get("k", KEEP_MS)).toBeNull();
    s.set("k", d("new@x.io", 5000), 5000);
    expect(s.get("k", 6000)?.account).toBe("new@x.io");
  });
  test("an account that omp does not have is kept as null, so the next look need not ask again for that", () => {
    const [s, file] = store();
    s.set("k", d(null, 10), 10);
    expect(new DetectedStore(file).get("k", 11)).toEqual(d(null, 10));
  });
  test("old entries are dropped on the way, and the file holds at most MAX_KEPT of the newest", () => {
    const [s, file] = store();
    s.set("stale", d("x", 0), 0);
    for (let i = 0; i < MAX_KEPT + 20; i++) s.set(`k${i}`, d("x", KEEP_MS + 10 + i), KEEP_MS + 10 + i);
    const kept = new DetectedStore(file);
    expect(kept.get("stale", KEEP_MS + 100)).toBeNull();
    expect(kept.get("k0", KEEP_MS + 100)).toBeNull(); // the oldest of the surplus went
    expect(kept.get(`k${MAX_KEPT + 19}`, KEEP_MS + 500)?.account).toBe("x");
    expect(Object.keys(JSON.parse(require("node:fs").readFileSync(file, "utf8")) as object).length).toBe(MAX_KEPT);
  });
  test("a damaged or hand-edited file is read as far as it makes sense", () => {
    const [, file] = store();
    writeFileSync(file, JSON.stringify({ ok: d("a@x.io", 1), bad: { provider: 5 }, worse: "text", nulls: null }));
    const s = new DetectedStore(file);
    expect([s.get("ok", 2)?.account, s.get("bad", 2), s.get("worse", 2), s.get("nulls", 2)]).toEqual(["a@x.io", null, null, null]);
    writeFileSync(file, "not json");
    expect(new DetectedStore(file).get("ok", 2)).toBeNull();
  });
});

describe("detectKey", () => {
  test("the session's log when there is one, else the pane", () => {
    expect(detectKey("%7", "/logs/s1.jsonl")).toBe("/logs/s1.jsonl");
    expect(detectKey("%7", undefined)).toBe("pane:%7");
    expect(detectKey("%7", null)).toBe("pane:%7");
  });
});
