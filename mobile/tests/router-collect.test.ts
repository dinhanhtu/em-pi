process.env.EM_PI_USAGE = "0";
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dropSkip, LiveCollect, SESSION_WINDOW_MS } from "../router-collect.ts";
import { liveCase, type LiveRow } from "../../model/harness/live.ts";

const dir = mkdtempSync(join(tmpdir(), "live-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const mk = (cap = 1000) => {
  const file = join(dir, `live-${Math.random().toString(16).slice(2)}.jsonl`);
  let now = 1000;
  return {
    c: new LiveCollect(() => file, () => now, cap, () => {}),
    lines: (): Record<string, unknown>[] => {
      try {
        return readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
      } catch {
        return [];
      }
    },
    tick: (ms: number) => { now += ms; },
  };
};
const SHOWN = { panes: ["%1", "%12"], projects: ["em-pi", "koufu"], docs: ["README.md"], entries: [] };
const FWD = { do: "forward", pane: "%12", skill: null, skip: 3 };

test("a proposal is no row until its outcome, a finished one is exactly the contract shape", () => {
  const { c, lines } = mk();
  const id = c.record({ text: "tell atlas to run the tests", port: 4790, shown: SHOWN, proposed: FWD, skip: 3 });
  expect(id).toBeTruthy();
  expect(lines()).toEqual([]);
  expect(c.finish(id, FWD)).toBe(true);
  const rows = lines();
  expect(rows.length).toBe(1);
  expect(Object.keys(rows[0]!).sort()).toEqual(["accepted", "edited", "port", "proposed", "shown", "text", "ts"].sort());
  expect(rows[0]!.accepted).toEqual(FWD);
  expect(rows[0]!.edited).toBe(false);
  expect(rows[0]!.port).toBe(4790);
  expect(rows[0]!.shown).toEqual(SHOWN);
});

test("an off answer is a complete row at once", () => {
  const { c, lines } = mk();
  const id = c.record({ text: "hello", port: 4790, shown: SHOWN, proposed: null, off: "down" });
  expect(id).toBe("");
  expect(lines()[0]!.off).toBe("down");
  expect(lines()[0]!.accepted).toBe(null);
});

test("finish on an unknown or double id fails without writing", () => {
  const { c, lines } = mk();
  const id = c.record({ text: "x", port: 4790, shown: SHOWN, proposed: FWD, skip: 0 });
  expect(c.finish("deadbeefdeadbeef", FWD)).toBe(false);
  expect(c.finish(id, FWD)).toBe(true);
  expect(c.finish(id, FWD)).toBe(false);
  expect(lines().length).toBe(1);
});

test("a proposal nobody answers becomes an unresolved row past the window", () => {
  const { c, lines, tick } = mk();
  c.record({ text: "x", port: 4790, shown: SHOWN, proposed: FWD, skip: 0 });
  tick(SESSION_WINDOW_MS + 1);
  c.record({ text: "y", port: 4790, shown: SHOWN, proposed: null, off: "busy" });
  const rows = lines();
  expect(rows.length).toBe(2);
  expect(rows[0]!.text).toBe("x");
  expect(rows[0]!.accepted).toBe(null);
  expect(rows[0]!.edited).toBe(false);
});

test("a manual send closes the proposal it carried, same pane unedited, other pane edited", () => {
  const a = mk();
  a.c.record({ text: "tell atlas to run the tests", port: 4790, shown: SHOWN, proposed: FWD, skip: 3 });
  a.c.noticeSend("%12", "run the tests");
  expect(a.lines()[0]!.accepted).toEqual({ do: "forward", pane: "%12", skill: null, skip: 0 });
  expect(a.lines()[0]!.edited).toBe(false);
  const b = mk();
  b.c.record({ text: "run the tests", port: 4790, shown: SHOWN, proposed: FWD, skip: 0 });
  b.c.noticeSend("%1", "run the tests");
  expect((b.lines()[0]!.accepted as { pane: string }).pane).toBe("%1");
  expect(b.lines()[0]!.edited).toBe(true);
});

test("trimming past the cap drops the oldest and counts rows honestly", () => {
  const { c, lines } = mk(3);
  for (let i = 0; i < 5; i++) c.record({ text: `m${i}`, port: 4790, shown: SHOWN, proposed: null, off: "busy" });
  const rows = lines();
  expect(rows.length).toBe(3);
  expect(rows.map((r) => r.text)).toEqual(["m2", "m3", "m4"]);
  expect(c.count()).toBe(3);
});

test("an unwritable file is a counted failure, never a thrown one", () => {
  const c = new LiveCollect(() => "/proc/nope/live.jsonl", Date.now, 1000, () => {});
  expect(() => c.record({ text: "x", port: 4790, shown: SHOWN, proposed: null, off: "busy" })).not.toThrow();
  expect(c.failed()).toBe(1);
});

test("a collected row replays as a harness case without conversion", () => {
  const { c, lines } = mk();
  const id = c.record({ text: "tell atlas to run the tests", port: 4790, shown: SHOWN, proposed: FWD, skip: 3 });
  c.finish(id, FWD);
  const row = lines()[0]! as unknown as LiveRow;
  const kase = liveCase(row);
  expect(kase.message).toBe("tell atlas to run the tests");
  expect(kase.scene.panes.map((p) => p.id)).toEqual(["%1", "%12"]);
  expect(kase.scene.docs).toEqual(["README.md"]);
  expect(kase.expect as unknown).toEqual(FWD);
});

test("dropSkip peels the addressing words", () => {
  expect(dropSkip("tell atlas to run the tests", 3)).toBe("run the tests");
  expect(dropSkip("run it", 0)).toBe("run it");
  expect(dropSkip("run it", 5)).toBe("run it");
});
