import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { QueueRunner, SETTLE_MS, type RunnerDeps } from "../queue-runner.ts";
import { handleQueued } from "../queued-routes.ts";
import { MAX_QUEUED, QueueStore, STALE_MS, lineOf, type Queued } from "../queued.ts";
import type { PaneStatus } from "../status.ts";
import type { PaneInfo } from "../tmux.ts";

const dir = mkdtempSync(join(tmpdir(), "queued-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const row = (over: Partial<Queued> = {}): Queued => ({ id: `r${++n}`, paneId: "%3", key: "S%3", cwd: "/w/proj", agent: "omp", text: "continue", notBefore: 0, createdAt: 0, ...over });
const pane = (over: Partial<PaneInfo> = {}) => ({ paneId: "%3", server: "S", cwd: "/w/proj", ...over }) as PaneInfo;

function rig(rows: Queued[], panes: PaneInfo[] = [pane()]) {
  const store = new QueueStore(join(dir, `q${++n}.json`));
  for (const r of rows) store.add(r);
  const state = { status: "idle" as PaneStatus, agent: "omp" as string | null, sent: [] as string[], told: [] as string[], okSend: true };
  const deps: RunnerDeps = {
    panes: async () => panes,
    probe: async () => ({ status: state.status, agent: state.agent }),
    send: async (_id, text) => (state.sent.push(text), state.okSend),
    tell: async (p) => void state.told.push(p.title),
  };
  return { store, state, runner: new QueueRunner(store, deps) };
}

describe("queued messages: when they go out", () => {
  test("only once the agent has been idle for the settle time, and not before the message's time", async () => {
    const { runner, state, store } = rig([row({ notBefore: 10_000 })]);
    await runner.tick(5_000);
    await runner.tick(10_000 + SETTLE_MS * 2); // first idle sighting: starts the settle clock
    expect(state.sent).toEqual([]);
    await runner.tick(10_000 + SETTLE_MS * 3);
    expect(state.sent).toEqual(["continue"]);
    expect(store.list()).toEqual([]);
    expect(state.told).toEqual(["Sent your queued message · proj"]);
  });

  test("never over a question or into a run: working or needs-you resets the settle clock", async () => {
    const { runner, state } = rig([row()]);
    await runner.tick(1_000);
    state.status = "attention";
    await runner.tick(1_000 + SETTLE_MS);
    state.status = "working";
    await runner.tick(2_000 + SETTLE_MS);
    state.status = "idle";
    await runner.tick(3_000 + SETTLE_MS); // idle again, but only just
    await runner.tick(3_000 + SETTLE_MS + 1_000);
    expect(state.sent).toEqual([]);
    await runner.tick(3_000 + SETTLE_MS * 2 + 1_000);
    expect(state.sent).toEqual(["continue"]);
  });

  test("two messages for one pane go out one at a time, each after the agent is idle again", async () => {
    const { runner, state } = rig([row({ text: "one" }), row({ text: "two" })]);
    await runner.tick(0);
    await runner.tick(SETTLE_MS);
    expect(state.sent).toEqual(["one"]);
    await runner.tick(SETTLE_MS + 1_000); // the agent has not started on "one" yet: "two" has to wait its own settle time
    expect(state.sent).toEqual(["one"]);
    await runner.tick(SETTLE_MS * 2 + 1_000);
    expect(state.sent).toEqual(["one", "two"]);
  });

  test("a pane that is gone, a different pane under the same number, or another agent is never typed into", async () => {
    for (const [panes, agent] of [
      [[], "omp"],
      [[pane({ server: "other" })], "omp"],
      [[pane({ cwd: "/elsewhere" })], "omp"],
      [[pane()], "claude"],
    ] as const) {
      const { runner, state, store } = rig([row()], [...panes]);
      state.agent = agent;
      await runner.tick(SETTLE_MS * 5);
      expect(state.sent).toEqual([]);
      expect(store.list()).toEqual([]);
      expect(state.told).toEqual(["Could not send your queued message · proj"]);
    }
  });

  test("a message that waited a day for an idle agent is dropped, and a failed delivery is reported", async () => {
    const stale = rig([row({ notBefore: 0 })]);
    stale.state.status = "working";
    await stale.runner.tick(STALE_MS + 1);
    expect(stale.store.list()).toEqual([]);
    expect(stale.state.told).toEqual(["Could not send your queued message · proj"]);

    const bad = rig([row()]);
    bad.state.okSend = false;
    await bad.runner.tick(0);
    await bad.runner.tick(SETTLE_MS);
    expect(bad.state.told).toEqual(["Could not send your queued message · proj"]);
    expect(bad.store.list()).toEqual([]);
  });
});

describe("queue store and routes", () => {
  test("survives a restart, is private, holds at most MAX_QUEUED, and removing returns the row", () => {
    const f = join(dir, "persist.json");
    const s = new QueueStore(f);
    const a = row();
    expect(s.add(a)).toBe(true);
    expect(new QueueStore(f).list()).toEqual([a]);
    expect((statSync(f).mode & 0o777).toString(8)).toBe("600");
    for (let i = 1; i < MAX_QUEUED; i++) s.add(row());
    expect(s.add(row())).toBe(false);
    expect(s.remove(a.id)).toEqual(a);
    expect(s.remove(a.id)).toBeNull();
  });

  const call = async (store: QueueStore, method: string, path: string, body?: unknown, auth = "Bearer tok") => {
    const url = new URL(`http://x${path}`);
    const res = await handleQueued(new Request(url.href, { method, headers: { authorization: auth, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), url, "tok", store, 1_000_000);
    return res!;
  };

  test("refuses empty or oversized text, a time more than 8 days ahead and a wrong token; lists one pane's messages; cancels", async () => {
    const store = new QueueStore(join(dir, "routes.json"));
    expect((await call(store, "POST", "/api/panes/%253/queue", { text: "   " })).status).toBe(400);
    expect((await call(store, "POST", "/api/panes/%253/queue", { text: "x".repeat(4001) })).status).toBe(400);
    expect((await call(store, "POST", "/api/panes/%253/queue", { text: "hi", at: 1_000_000 + 9 * 86_400_000 })).status).toBe(400);
    expect((await call(store, "POST", "/api/panes/%253/queue", { text: "hi" }, "Bearer nope")).status).toBe(401);
    expect((await call(store, "GET", "/api/queued", undefined, "Bearer nope")).status).toBe(401);
    store.add(row({ paneId: "%3", text: "mine" }));
    const other = row({ paneId: "%4", text: "other" });
    store.add(other);
    const list = (await (await call(store, "GET", "/api/queued?pane=%253")).json()) as { items: { text: string; key?: string }[] };
    expect(list.items.map((i) => i.text)).toEqual(["mine"]);
    expect(list.items[0]).not.toHaveProperty("key");
    expect((await call(store, "POST", `/api/queued/${other.id}/cancel`)).status).toBe(200);
    expect((await call(store, "POST", `/api/queued/${other.id}/cancel`)).status).toBe(404);
  });
});

describe("pictures with a queued message", () => {
  const pics = join(dir, "uploads");
  mkdirSync(pics, { recursive: true });
  const png = (name: string) => (writeFileSync(join(pics, name), "x"), join(pics, name));
  const withUploads = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const old = process.env.MOBILE_UPLOAD_DIR;
    process.env.MOBILE_UPLOAD_DIR = pics;
    try {
      return await fn();
    } finally {
      if (old === undefined) delete process.env.MOBILE_UPLOAD_DIR;
      else process.env.MOBILE_UPLOAD_DIR = old;
    }
  };
  const post = (body: unknown) => {
    const url = new URL("http://x/api/panes/%253/queue");
    return handleQueued(new Request(url.href, { method: "POST", headers: { authorization: "Bearer tok", "content-type": "application/json" }, body: JSON.stringify(body) }), url, "tok", new QueueStore(join(dir, `p${++n}.json`)), 1_000_000).then((r) => r!);
  };

  test("only a file this server saved as an upload is accepted, at most four, and one that is still there", async () => {
    await withUploads(async () => {
      const good = png("20261206150000-0123abcd.png");
      expect((await post({ text: "", files: ["/etc/passwd"] })).status).toBe(400);
      expect((await post({ text: "", files: [`${pics}/../uploads/20261206150000-0123abcd.png`] })).status).toBe(400);
      expect((await post({ text: "", files: [join(pics, "notes.txt")] })).status).toBe(400);
      expect((await post({ text: "", files: [join(pics, "20261206150000-ffffffff.png")] })).status).toBe(400);
      expect((await post({ text: "", files: [good, good, good, good, good] })).status).toBe(400);
      expect((await post({ text: "", files: "x" })).status).toBe(400);
      expect((await post({ text: "", files: [] })).status).toBe(400);
      expect((await post({ text: "", files: [good] })).status, "valid: only the missing pane stops it").not.toBe(400);
    });
  });

  test("a message with pictures may not wait past the week uploads are kept", async () => {
    await withUploads(async () => {
      const good = png("20261206150001-0123abce.png");
      expect((await post({ text: "hi", files: [good], at: 1_000_000 + 6 * 86_400_000 })).status).toBe(400);
      expect((await post({ text: "hi", files: [good], at: 1_000_000 + 4 * 86_400_000 })).status).not.toBe(400);
    });
  });

  test("the line typed in is @path for each picture, a space, the words; a picture gone by then is left out and counted", () => {
    const a = png("20261206150002-0123abcf.png");
    expect(lineOf({ text: "what is this?", files: [a] })).toEqual({ line: `@${a} what is this?`, missing: 0 });
    expect(lineOf({ text: "", files: [a] }).line).toBe(`@${a} `);
    const gone = join(pics, "20261206150003-00000000.png");
    expect(lineOf({ text: "hi", files: [gone, a] })).toEqual({ line: `@${a} hi`, missing: 1 });
    expect(lineOf({ text: "plain" })).toEqual({ line: "plain", missing: 0 });
  });

  test("the runner types that line, with a picture that has gone left out", async () => {
    const a = png("20261206150004-0123abd0.png");
    const gone = join(pics, "20261206150005-00000001.png");
    const { runner, state } = rig([row({ text: "look", files: [gone, a] })]);
    await runner.tick(0);
    await runner.tick(SETTLE_MS);
    expect(state.sent).toEqual([`@${a} look`]);
    expect(state.told).toEqual(["Sent your queued message · proj"]);
  });

  test("a stored row with a damaged files list is ignored, an old row without one still loads", () => {
    const f = join(dir, "mixed.json");
    writeFileSync(f, JSON.stringify([row({ id: "old" }), { ...row({ id: "bad" }), files: [1] }, row({ id: "new", files: ["/p"] })]));
    expect(new QueueStore(f).list().map((r) => r.id)).toEqual(["old", "new"]);
  });
});
