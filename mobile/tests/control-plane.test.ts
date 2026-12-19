import { describe, expect, test } from "bun:test";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agentOf, isAllowedKey, keyBytes } from "../agents.ts";
import { isAuthed, isDirect, loadToken, requireWrite } from "../auth.ts";
import { parseTasks } from "../emtasks.ts";
import { Digest } from "../digest-service.ts";
import { DEDUPE_MS, IdleTracker, Notifier, buildPayload, type FinishEvent } from "../notify.ts";
import { SubscriptionStore, loadVapid, sendToAll, type Subscription } from "../push.ts";
import { handleApi, type ApiContext } from "../routes.ts";
import { lastAnswerLine } from "../../extensions/em-mobile-notify.ts";

const req = (path: string, init: RequestInit & { headers?: Record<string, string> } = {}) =>
  new Request(`http://localhost:4790${path}`, init);
const tmp = () => mkdtempSync(join(tmpdir(), "em-pi-test-"));
const sub = (n: number): Subscription => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: "k", auth: "a" } });

describe("write gate", () => {
  test("write routes are refused when no token is configured", () => {
    expect(requireWrite(req("/x", { method: "POST" }), null)?.status).toBe(403);
  });
  test("write routes need the token once configured", () => {
    expect(requireWrite(req("/x"), "t")?.status).toBe(401);
    expect(requireWrite(req("/x", { headers: { authorization: "Bearer t" } }), "t")).toBeNull();
    expect(requireWrite(req("/x", { headers: { cookie: "a=b; dash_token=t" } }), "t")?.status).toBe(401); // the shared token is not a cookie
    expect(isAuthed(req("/x", { headers: { authorization: "Bearer tt" } }), "t")).toBe(false);
  });
  test("proxy headers mark a request as not direct", () => {
    expect(isDirect(req("/x"))).toBe(true);
    expect(isDirect(req("/x", { headers: { "cf-connecting-ip": "1.2.3.4" } }))).toBe(false);
    expect(isDirect(req("/x", { headers: { "x-forwarded-for": "1.2.3.4" } }))).toBe(false);
  });
  test("token falls back to the config file; env wins", () => {
    const dir = tmp();
    expect(loadToken({}, dir)).toBeNull();
    Bun.write(join(dir, "mobile-token"), "from-file\n");
    expect(loadToken({}, dir)).toBe("from-file");
    expect(loadToken({ MOBILE_DASHBOARD_TOKEN: "from-env" }, dir)).toBe("from-env");
  });
});

describe("agent panes and keys", () => {
  test("only known agents are interactive", () => {
    expect(agentOf("agy")).toBe("agy");
    expect(agentOf("claude")).toBe("claude");
    expect(agentOf("zsh")).toBeNull();
    expect(agentOf("nvim")).toBeNull();
  });
  test("only the allowlisted keys pass", () => {
    expect([keyBytes("C-c"), keyBytes("C-d"), keyBytes("C-l"), keyBytes("M-x"), keyBytes("M-Up"), keyBytes("M-Enter"), keyBytes("["), keyBytes("Escape"), keyBytes("BSpace"), keyBytes("BTab"), keyBytes("DC"), keyBytes("PageDown")]).toEqual(["\x03", "\x04", "\x0c", "\x1bx", "\x1b\x1b[A", "\x1b\r", "[", "\x1b", "\x7f", "\x1b[Z", "\x1b[3~", "\x1b[6~"]);
    for (const k of ["Enter", "Escape", "C-c", "Tab", "BSpace", "BTab", "Home", "End", "DC", "PageUp", "PageDown", "Up", "Down", "Left", "Right", "y", "n"]) expect(isAllowedKey(k)).toBe(true);
    for (const k of ["[", "]", "C-d", "C-r", "M-x", "M-Up", "M-[", "M-Escape"]) expect(isAllowedKey(k)).toBe(true);
    for (const k of ["q", "toString", "", 3, null, "C-C", "C-1", "C--", "M--", "-", "M-", "M-qq", "C-M-x", "M-toString", "C-"]) expect(isAllowedKey(k)).toBe(false);
  });
});

describe("em task parsing", () => {
  test("skips log lines before the JSON array", () => {
    const out = `2026-12-03T06:18:58Z  INFO em: scaffold\n[\n {"task_id":"A-1","feature_slug":"f","description":"d","status":"todo","phase":null}\n]\n`;
    expect(parseTasks(out)).toEqual([{ task_id: "A-1", feature_slug: "f", description: "d", status: "todo", phase: null }]);
  });
  test("an empty board is an empty list; garbage throws", () => {
    expect(parseTasks("INFO x\n[]")).toEqual([]);
    expect(() => parseTasks("error: nope")).toThrow();
  });
});

describe("finish notifications", () => {
  const ev = (over: Partial<FinishEvent> = {}): FinishEvent => ({
    paneId: "%1", agent: "omp", project: "em", summary: "Done", source: "hook", ...over,
  });

  test("payload names the agent and project and truncates the body", () => {
    const p = buildPayload(ev({ summary: "x".repeat(500), source: "idle" }));
    expect(p.title).toBe("omp looks idle · em");
    expect(p.body.length).toBe(140);
    expect(p.paneId).toBe("%1");
  });

  test("a second finish for the same pane inside the window is dropped, other panes are not", async () => {
    let t = 1000;
    const sent: string[] = [];
    const n = new Notifier(async (p) => (sent.push(p.tag), 1), () => {}, () => t);
    expect((await n.finish(ev())).deduped).toBe(false);
    t += DEDUPE_MS - 1;
    expect((await n.finish(ev())).deduped).toBe(true);
    expect((await n.finish(ev({ paneId: "%2" }))).deduped).toBe(false);
    t += 2;
    expect((await n.finish(ev())).deduped).toBe(false);
    expect(sent).toEqual(["finish-%1", "finish-%2", "finish-%1"]);
  });

  test("a hook event covers the idle edge of the same run", async () => {
    const tracker = new IdleTracker(10_000, 20_000);
    const n = new Notifier(async () => 1, (id) => tracker.cover(id));
    tracker.observe("%1", "a", 0);
    tracker.observe("%1", "b", 1_000);
    tracker.observe("%1", "c", 15_000);
    await n.finish(ev());
    expect(tracker.observe("%1", "c", 40_000)).toBe(false);
  });

  test("idle fires once after a long run then a quiet period", () => {
    const t = new IdleTracker(10_000, 20_000);
    t.observe("%1", "a", 0);
    t.observe("%1", "b", 1_000);
    t.observe("%1", "c", 12_000);
    expect(t.observe("%1", "c", 31_999)).toBe(false);
    expect(t.observe("%1", "c", 32_000)).toBe(true);
    expect(t.observe("%1", "c", 60_000)).toBe(false);
  });

  test("a short burst of output never reports idle", () => {
    const t = new IdleTracker(10_000, 20_000);
    t.observe("%1", "a", 0);
    t.observe("%1", "b", 1_000);
    t.observe("%1", "c", 3_000);
    expect(t.observe("%1", "c", 30_000)).toBe(false);
  });

  test("a pause shorter than the quiet period continues the same run", () => {
    const t = new IdleTracker(10_000, 20_000);
    t.observe("%1", "a", 0);
    t.observe("%1", "b", 1_000);
    t.observe("%1", "c", 15_000);
    t.observe("%1", "d", 30_000);
    expect(t.observe("%1", "d", 49_999)).toBe(false);
    expect(t.observe("%1", "d", 50_000)).toBe(true);
  });

  test("omp hook summary is the first line of the last assistant text", () => {
    const msgs = [
      { role: "assistant", content: [{ type: "text", text: "old" }] },
      { role: "user", content: "q" },
      { role: "assistant", content: [{ type: "thinking", text: "hmm" }, { type: "text", text: "\n\nAll done.\nmore" }] },
    ];
    expect(lastAnswerLine(msgs)).toBe("All done.");
    expect(lastAnswerLine([{ role: "user", content: "q" }])).toBe("");
  });
});

describe("push delivery", () => {
  test("expired subscriptions are removed, transient failures kept", async () => {
    const store = new SubscriptionStore(tmp());
    for (const n of [1, 2, 3]) store.add(sub(n));
    const send = async (s: Subscription) => {
      if (s.endpoint.endsWith("/2")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (s.endpoint.endsWith("/3")) throw Object.assign(new Error("boom"), { statusCode: 500 });
    };
    const r = await sendToAll(store, send, { title: "t", body: "b", paneId: null, tag: "x" });
    expect(r).toEqual({ sent: 1, pruned: 1 });
    expect(store.list().map((s) => s.endpoint)).toEqual(["https://push.example/1", "https://push.example/3"]);
  });

  test("subscription and VAPID files are private, VAPID keys are stable", () => {
    const dir = tmp();
    const a = loadVapid(dir);
    expect(loadVapid(dir)).toEqual(a);
    new SubscriptionStore(dir).add(sub(1));
    for (const f of ["vapid.json", "push-subs.json"]) expect(statSync(join(dir, f)).mode & 0o777).toBe(0o600);
  });

  test("re-subscribing the same endpoint does not duplicate it", () => {
    const store = new SubscriptionStore(tmp());
    store.add(sub(1));
    store.add(sub(1));
    expect(store.list()).toHaveLength(1);
  });
});

describe("routes", () => {
  const ctx = (token: string | null): ApiContext => {
    const dir = tmp();
    return {
      token,
      store: new SubscriptionStore(dir),
      vapid: loadVapid(dir),
      send: async () => {},
      notifier: new Notifier(async () => 1),
      digest: new Digest(async () => 1, async () => [], join(dir, "digest.json")),
    };
  };
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    req(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
  const call = (r: Request, c: ApiContext) => handleApi(r, new URL(r.url), c);
  const auth = { authorization: "Bearer t" };

  test("send and key are refused without a configured token", async () => {
    const c = ctx(null);
    expect((await call(post("/api/panes/%251/send", { text: "hi" }), c))?.status).toBe(403);
    expect((await call(post("/api/panes/%251/key", { key: "Enter" }), c))?.status).toBe(403);
    expect((await call(post("/api/notify", { agent: "omp" }), c))?.status).toBe(403);
  });

  test("bad pane ids, text and keys are rejected before touching tmux", async () => {
    const c = ctx("t");
    expect((await call(post("/api/panes/abc/send", { text: "hi" }, auth), c))?.status).toBe(400);
    expect((await call(post("/api/panes/%251/send", { text: "" }, auth), c))?.status).toBe(400);
    expect((await call(post("/api/panes/%251/send", { text: "x".repeat(4001) }, auth), c))?.status).toBe(400);
    expect((await call(post("/api/panes/%251/key", { key: "q" }, auth), c))?.status).toBe(400);
  });

  test("a flattened link's raw percent escape reads as a bad id, not a crash", async () => {
    const c = ctx("t");
    // "%99" is no valid escape (decodeURIComponent throws), "%12" decodes to a control byte.
    for (const raw of ["%99", "%zz", "%12"]) {
      const r = await call(req(`/api/panes/${raw}/screen`, { headers: auth }), c);
      expect(r?.status).toBe(400);
      expect(await r?.json()).toEqual({ ok: false, error: "Bad pane id." });
    }
  });

  test("finish events through a proxy are refused, direct ones are accepted", async () => {
    const c = ctx("t");
    expect((await call(post("/api/notify", { agent: "omp" }, { ...auth, "cf-connecting-ip": "1.1.1.1" }), c))?.status).toBe(403);
    const ok = await call(post("/api/notify", { agent: "omp", project: "em", summary: "ok", paneId: "%3" }, auth), c);
    expect(await ok?.json()).toEqual({ ok: true, sent: 1, deduped: false });
  });

  test("only well-formed https push subscriptions are stored", async () => {
    const c = ctx("t");
    expect((await call(post("/api/push/subscribe", { endpoint: "http://x", keys: { p256dh: "a", auth: "b" } }, auth), c))?.status).toBe(400);
    expect((await call(post("/api/push/subscribe", sub(1), auth), c))?.status).toBe(200);
    expect(c.store.list()).toHaveLength(1);
  });

  test("unknown paths fall through", async () => {
    expect(await call(req("/nope"), ctx("t"))).toBeNull();
  });
});
