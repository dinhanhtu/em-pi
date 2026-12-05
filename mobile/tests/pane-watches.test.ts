import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Notifier } from "../notify.ts";
import { PaneMuteStore } from "../pane-mutes.ts";
import { handlePaneWatch } from "../pane-watch-routes.ts";
import { takeWatch } from "../pane-watches.ts";
import { SubscriptionStore, sendToAll, type PushPayload } from "../push.ts";

const dir = mkdtempSync(join(tmpdir(), "pwatch-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const ev = { paneId: "%3", agent: "omp", project: "p", summary: "done", source: "hook" as const };

describe("Notify when done", () => {
  test("a watched pane is announced once, through a mute and the dedupe window, and the next finish is held as usual", async () => {
    const watches = new PaneMuteStore(join(dir, "w1.json"));
    watches.set("%3", 60);
    const sent: (string | undefined)[] = [];
    const n = new Notifier(async (p) => (sent.push(p.kind), 1), () => {}, () => 0, () => true, (id) => takeWatch(id, watches));
    expect(await n.finish(ev)).toEqual({ sent: 1, deduped: false });
    expect(sent).toEqual([undefined]);
    expect(await n.finish(ev)).toEqual({ sent: 0, deduped: false }); // muted again once the watch is used up
    expect(watches.mutedUntil("%3")).toBeNull();
  });

  test("it reaches a device that turned finished alerts off, and an unwatched pane still obeys that setting", async () => {
    const store = new SubscriptionStore(join(dir, "subs"));
    store.add({ endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" }, prefs: { finish: false, needs: true, idle: true, quiet: null } });
    const got: PushPayload[] = [];
    const send = async (_s: unknown, body: string) => got.push(JSON.parse(body) as PushPayload);
    const watches = new PaneMuteStore(join(dir, "w2.json"));
    watches.set("%3", 60);
    const n = new Notifier((p) => sendToAll(store, send, p).then((r) => r.sent), () => {}, () => 0, () => false, (id) => takeWatch(id, watches));
    expect((await n.finish(ev)).sent).toBe(1);
    expect((await n.finish({ ...ev, paneId: "%4" })).sent).toBe(0);
    expect(got.map((p) => p.paneId)).toEqual(["%3"]);
  });

  test("the route refuses a body that does not say on or off, and a wrong token", async () => {
    const call = async (body: unknown, auth = "Bearer tok") => {
      const url = new URL("http://x/api/panes/%253/watch");
      return (await handlePaneWatch(new Request(url.href, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify(body) }), url, "tok"))!;
    };
    expect((await call({ on: "yes" })).status).toBe(400);
    expect((await call({ on: true }, "Bearer nope")).status).toBe(401);
  });
});
