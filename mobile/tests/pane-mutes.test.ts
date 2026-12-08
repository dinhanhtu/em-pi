import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PaneMuteStore } from "../pane-mutes.ts";
import { handlePaneMute } from "../pane-mute-routes.ts";
import { Notifier } from "../notify.ts";

const dir = mkdtempSync(join(tmpdir(), "pmute-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("muted panes", () => {
  test("a mute lasts its minutes, survives a restart, is private, and unmuting ends it", () => {
    const f = join(dir, "a.json");
    const s = new PaneMuteStore(f);
    s.set("%3", 60, 1000);
    expect(s.mutedUntil("%3", 1000 + 59 * 60_000)).toBe(1000 + 60 * 60_000);
    expect(s.mutedUntil("%3", 1000 + 60 * 60_000)).toBeNull();
    expect(new PaneMuteStore(f).mutedUntil("%3", 2000)).toBe(1000 + 60 * 60_000);
    expect((statSync(f).mode & 0o777).toString(8)).toBe("600");
    s.set("%3", 0, 2000);
    expect(new PaneMuteStore(f).mutedUntil("%3", 2000)).toBeNull();
  });
  test("muting one pane leaves another alone, and ended mutes are dropped from the file", () => {
    const f = join(dir, "b.json");
    const s = new PaneMuteStore(f);
    s.set("%1", 60, 0);
    s.set("%2", 480, 61 * 60_000);
    expect(s.mutedUntil("%1", 61 * 60_000)).toBeNull();
    expect(s.mutedUntil("%2", 61 * 60_000)).not.toBeNull();
    expect(Object.keys(JSON.parse(require("node:fs").readFileSync(f, "utf8")))).toEqual(["%2"]);
  });
});

describe("a muted pane's notifications", () => {
  const ev = { paneId: "%3", agent: "omp", project: "p", summary: "done", source: "idle" as const };
  test("finished is held back for that pane only, and a question still comes through", async () => {
    const sent: string[] = [];
    const covered: string[] = [];
    const n = new Notifier(async (p) => (sent.push(p.kind ?? ""), 1), (id) => covered.push(id), () => 0, (id) => id === "%3");
    expect(await n.finish(ev)).toEqual({ sent: 0, deduped: false });
    expect(await n.finish({ ...ev, paneId: "%4" })).toMatchObject({ sent: 1 });
    await n.needsYou({ paneId: "%3", agent: "omp", project: "p", question: "ok?", yesNo: true });
    expect(sent).toEqual(["idle", "needs"]);
    expect(covered).toContain("%3");
  });

  test("what a mute holds back is handed on to be recorded, not lost; what is sent is not", async () => {
    const held: string[] = [];
    const n = new Notifier(async () => 1, () => {}, () => 0, (id) => id === "%3", () => false, (p) => held.push(`${p.kind}:${p.paneId}`));
    await n.finish(ev);
    await n.finish({ ...ev, paneId: "%4" });
    expect(held).toEqual(["idle:%3"]);
  });

  test("the mute route rejects disallowed durations, bad pane ids and wrong tokens", async () => {
    const call = async (pane: string, body: unknown, auth = "Bearer tok") => {
      const url = new URL(`http://x/api/panes/${encodeURIComponent(pane)}/mute`);
      return (await handlePaneMute(new Request(url.href, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) }), url, "tok"))!;
    };
    expect((await call("%3", { minutes: 15 })).status).toBe(400);
    expect((await call("bad", { minutes: 60 })).status).toBe(400);
    expect((await call("%3", { minutes: 60 }, "Bearer nope")).status).toBe(401);
  });
});
