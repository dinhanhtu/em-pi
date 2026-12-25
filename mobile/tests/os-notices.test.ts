import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleOsNotices } from "../os-notice-routes.ts";
import { KEEP_MS, MAX_NOTICES, OsNoticeLog } from "../os-notices.ts";

const dir = mkdtempSync(join(tmpdir(), "os-notices-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const file = () => join(dir, `n${n++}.json`);

describe("os notices", () => {
  test("keeps newest first, drops a retried duplicate and empty ones, survives a restart privately", () => {
    const f = file();
    const log = new OsNoticeLog(f, () => 10_000);
    expect(log.add({ app: "Teams", title: "Ann", body: "lunch?", at: 5000 })).not.toBeNull();
    expect(log.add({ app: "Teams", title: "Ann", body: "lunch?", at: 5000 })).toBeNull();
    expect(log.add({ app: "Teams", title: " ", body: "" })).toBeNull();
    log.add({ app: "mail", title: "Invoice", body: "", at: 9000 });
    expect(new OsNoticeLog(f, () => 10_000).list().map((x) => x.title)).toEqual(["Invoice", "Ann"]);
    expect((statSync(f).mode & 0o777).toString(8)).toBe("600");
  });

  test("a sender's clock ahead of ours cannot put a notice in the future", () => {
    const log = new OsNoticeLog(file(), () => 10_000);
    expect(log.add({ title: "x", at: 99_999 })?.at).toBe(10_000);
  });

  test("marks several read at once, ignores unknown ids, and clears only the read ones", () => {
    const log = new OsNoticeLog(file(), () => 10_000);
    const [a, b, c] = ["a", "b", "c"].map((t, i) => log.add({ title: t, at: 1000 + i })!);
    expect(log.mark([a!.id, c!.id, "nope"], true)).toBe(2);
    expect(log.mark([a!.id], true)).toBe(0);
    expect(log.unread()).toBe(1);
    expect(log.clearRead()).toBe(2);
    expect(log.list().map((x) => x.id)).toEqual([b!.id]);
  });

  test("forgets what is older than two weeks and caps the list", () => {
    let now = 1_000_000;
    const log = new OsNoticeLog(file(), () => now);
    log.add({ title: "old", at: now });
    now += KEEP_MS + 1;
    expect(log.list()).toEqual([]);
    for (let i = 0; i < MAX_NOTICES + 5; i++) log.add({ title: `t${i}`, at: now - i });
    expect(log.list()).toHaveLength(MAX_NOTICES);
  });
});

describe("os notice routes", () => {
  const post = (path: string, body: unknown, auth = true) =>
    new Request(`http://x${path}`, { method: "POST", headers: auth ? { authorization: "Bearer tok" } : {}, body: JSON.stringify(body) });
  const call = (req: Request, log: OsNoticeLog) => handleOsNotices(req, new URL(req.url), "tok", log);

  test("an anonymous post is refused, a bad ids list is a 400, and a forward then a bulk mark round-trips", async () => {
    const log = new OsNoticeLog(file(), () => 10_000);
    expect((await call(post("/api/os-notices", { title: "hi" }, false), log))?.status).toBe(401);
    expect(await (await call(post("/api/os-notices", { app: "Teams", title: "hi", body: "there" }), log))?.json()).toEqual({ ok: true, added: true });
    expect((await call(post("/api/os-notices/read", { ids: "all" }), log))?.status).toBe(400);
    const id = log.list()[0]!.id;
    expect(await (await call(post("/api/os-notices/read", { ids: [id] }), log))?.json()).toEqual({ ok: true, changed: 1 });
    const got = (await (await call(new Request("http://x/api/os-notices", { headers: { authorization: "Bearer tok" } }), log))?.json()) as { unread: number };
    expect(got.unread).toBe(0);
  });
});
