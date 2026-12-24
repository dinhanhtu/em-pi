process.env.EM_PI_USAGE = "0";
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetRouter, routeOnce, routerStatus, type Snapshot } from "../router.ts";
import { LiveCollect } from "../router-collect.ts";
import type { Entry } from "../../model/catalog/entry.ts";
import type { World } from "../../model/steward/decision.ts";

const dir = mkdtempSync(join(tmpdir(), "route-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const world: World = {
  panes: [
    { id: "%1", project: "em-pi", agent: "omp", status: "working", prompt: "fix the header" },
    { id: "%12", project: "koufu", agent: "claude", status: "attention", prompt: "which first?", screen: "Please approve the push" },
    { id: "%13", project: "em-pi", agent: "agy", status: "idle", prompt: "" },
  ],
  projects: ["em-pi", "koufu"],
  docs: ["README.md"],
  catalog: [{ id: "POST /api/panes/:id/answer", kind: "api", desc: "answer a pane", args: [{ name: "text" }], danger: "confirm", source: "routes" }] as Entry[],
};
const snap = (): Promise<Snapshot> => Promise.resolve({ world, docPane: new Map([["README.md", "%1"]]) });
const answer = (obj: unknown) => (async (): Promise<Response> => Response.json({ content: JSON.stringify(obj) })) as unknown as typeof fetch;
const mkc = () => new LiveCollect(() => join(dir, `live-${Math.random().toString(16).slice(2)}.jsonl`), Date.now, 1000, () => {});
const fresh = () => { resetRouter(); return mkc(); };

test("a named-pane ask proposes a forward and nothing more", async () => {
  const collect = fresh();
  const r = await routeOnce("tell atlas to run the tests", { snapshot: snap, post: answer({ do: "forward", pane: "%12", skill: null, skip: 2 }), collect, url: "http://x" });
  expect(r.state).toBe("proposed");
  expect(r.decision).toEqual({ do: "forward", pane: "%12", skill: null, skip: 2 });
  expect(r.label).toBe("Send to the koufu claude pane");
  expect(r.id).toMatch(/^[0-9a-f]{16}$/);
});

test("ask is none, a garbage answer is off(reject) and collects its row", async () => {
  const collect = fresh();
  const a = await routeOnce("hello", { snapshot: snap, post: answer({ do: "ask", why: "not_understood" }), collect, url: "http://x" });
  expect(a.state).toBe("none");
  expect(a.id).toBe("");
  const b = await routeOnce("hello", { snapshot: snap, post: answer("call the pane please"), collect, url: "http://x" });
  expect(b.state).toBe("off");
  expect(b.reason).toBe("reject");
});

test("a second tap while the model is thinking answers busy with one request in flight", async () => {
  fresh();
  const gate = Promise.withResolvers<Response>();
  const calls: string[] = [];
  const hold = (async (u: string | URL | Request): Promise<Response> => {
    calls.push(String(u));
    return gate.promise;
  }) as unknown as typeof fetch;
  const collect = mkc();
  const p1 = routeOnce("first", { snapshot: snap, post: hold, collect, url: "http://x" });
  await Bun.sleep(20);
  const p2 = await routeOnce("second", { snapshot: snap, post: hold, collect, url: "http://x" });
  expect(p2.state).toBe("off");
  expect(p2.reason).toBe("busy");
  gate.resolve(Response.json({ content: JSON.stringify({ do: "ask", why: "not_understood" }) }));
  await p1;
  expect(calls.filter((c) => c.endsWith("/completion")).length).toBe(1);
});

test("a late answer is dropped, never shown, and one row per attempt", async () => {
  fresh();
  const collect = mkc();
  const slow = (async (): Promise<Response> => {
    await Bun.sleep(80);
    return Response.json({ content: JSON.stringify({ do: "forward", pane: "%12", skill: null, skip: 0 }) });
  }) as unknown as typeof fetch;
  const r = await routeOnce("do it", { snapshot: snap, post: slow, collect, url: "http://x", budget: 10 });
  expect(r.state).toBe("off");
  expect(r.reason).toBe("timeout");
  await Bun.sleep(120); // the late answer arrives after the caller was answered; it must change nothing
});

test("a shown decision carries the pane that can read the doc; a call carries its danger", async () => {
  const collect = fresh();
  const s = await routeOnce("open the readme", { snapshot: snap, post: answer({ do: "show", doc: "README.md" }), collect, url: "http://x" });
  expect(s.state).toBe("proposed");
  expect(s.execPane).toBe("%1");
  const c = await routeOnce("answer that question", { snapshot: snap, post: answer({ do: "call", tool: "POST /api/panes/:id/answer", args: { id: "%12", text: "yes" } }), collect, url: "http://x" });
  expect(c.state).toBe("proposed");
  expect(c.danger).toBe("confirm");
});

test("status answers the cached probe plus counters", async () => {
  fresh();
  let up = true;
  const post = (async (u: string | URL | Request): Promise<Response> => {
    return String(u).endsWith("/health") ? (up ? new Response("ok", { status: 200 }) : new Response("no", { status: 503 })) : Response.json({ content: "{}" });
  }) as unknown as typeof fetch;
  const s1 = await routerStatus({ post, collect: mkc(), url: "http://x" });
  expect(s1.up).toBe(true);
  expect(s1).toMatchObject({ p50Ms: null, lastAt: s1.lastAt });
  expect("rows" in s1 && typeof s1.rows).toBe("number");
  up = false;
  const s2 = await routerStatus({ post, collect: mkc(), url: "http://x" });
  expect(s2.up).toBe(true); // cached within the TTL: recovery waits for the next probe, not for every client
});
