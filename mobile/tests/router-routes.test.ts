process.env.EM_PI_USAGE = "0";
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleRouter } from "../router-routes.ts";
import { LiveCollect, setLiveCollect } from "../router-collect.ts";
import { resetRouter, type Snapshot } from "../router.ts";
import type { World } from "../../model/steward/decision.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-router-routes-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));
const TOKEN = "test-tok";

const req = (method: string, path: string, auth: string | null = `Bearer ${TOKEN}`, body?: unknown) =>
  new Request(`http://x:4790${path}`, { method, headers: { ...(auth ? { authorization: auth } : {}), "content-type": "application/json" }, body: body !== undefined ? JSON.stringify(body) : undefined });
const url = (path: string) => new URL(`http://x:4790${path}`);

const world: World = {
  panes: [{ id: "%12", project: "koufu", agent: "claude", status: "attention", prompt: "which first?" }],
  projects: ["koufu"],
  docs: [],
  catalog: [],
};
const deps = { snapshot: (): Promise<Snapshot> => Promise.resolve({ world, docPane: new Map<string, string>() }), post: ((async (): Promise<Response> => Response.json({ content: JSON.stringify({ do: "forward", pane: "%12", skill: null, skip: 2 }) }))) as unknown as typeof fetch };
const file = () => join(tmp, "live.jsonl");
const rows = (): Record<string, unknown>[] => {
  try {
    return readFileSync(file(), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
  } catch {
    return [];
  }
};

function freshCollect(): LiveCollect {
  resetRouter();
  rmSync(file(), { force: true });
  const c = new LiveCollect(file, Date.now, 1000, () => {});
  setLiveCollect(c);
  return c;
}

afterAll(() => setLiveCollect(null));

test("every router route demands the token", async () => {
  freshCollect();
  expect((await handleRouter(req("GET", "/api/router/status", null), url("/api/router/status"), TOKEN))?.status).toBe(401);
  expect((await handleRouter(req("POST", "/api/router", null, { text: "hi" }), url("/api/router"), TOKEN))?.status).toBe(401);
  expect((await handleRouter(req("POST", "/api/router/confirm", null, { id: "0".repeat(16), action: null }), url("/api/router/confirm"), TOKEN))?.status).toBe(401);
  expect(rows().length).toBe(0);
});

test("an empty ask is a 400 and collects nothing", async () => {
  freshCollect();
  const r = await handleRouter(req("POST", "/api/router", undefined, { text: "   " }), url("/api/router"), TOKEN, deps);
  expect(r?.status).toBe(400);
  expect(rows().length).toBe(0);
});

test("a long ask is clamped to the 600-character prompt budget the row keeps", async () => {
  freshCollect();
  const r = (await (await handleRouter(req("POST", "/api/router", undefined, { text: "w ".repeat(500) }), url("/api/router"), TOKEN, deps))!.json()) as { state: string; id: string; decision: { pane: string } };
  expect(r.state).toBe("proposed");
  expect(rows().length).toBe(0); // pending until its outcome
  expect(r.decision.pane).toBe("%12");
  await handleRouter(req("POST", "/api/router/confirm", undefined, { id: r.id, action: null, edited: false }), url("/api/router/confirm"), TOKEN);
  expect((rows()[0]!.text as string).length).toBe(600);
});

test("the proposal answers with its label and id; confirm closes the row", async () => {
  freshCollect();
  const r = (await (await handleRouter(req("POST", "/api/router", undefined, { text: "tell atlas to run the tests" }), url("/api/router"), TOKEN, deps))!.json()) as { id: string; label: string; state: string; danger: string };
  expect(r.state).toBe("proposed");
  expect(r.label).toBe("Send to the koufu claude pane");
  const c = (await handleRouter(req("POST", "/api/router/confirm", undefined, { id: r.id, action: { do: "forward", pane: "%12", skill: null, skip: 2 } }), url("/api/router/confirm"), TOKEN))!;
  expect(c.status).toBe(200);
  expect(rows()[0]!.edited as boolean).toBe(false);
});

test("a confirm for a gone proposal is a 404, and a bad id a 400", async () => {
  freshCollect();
  expect((await handleRouter(req("POST", "/api/router/confirm", undefined, { id: "0".repeat(16), action: null }), url("/api/router/confirm"), TOKEN))?.status).toBe(404);
  const r = await handleRouter(req("POST", "/api/router", undefined, { text: "hi" }), url("/api/router"), TOKEN, deps);
  const body = (await r!.json()) as { id: string };
  expect((await handleRouter(req("POST", "/api/router/confirm", undefined, { id: "zz", action: null }), url("/api/router/confirm"), TOKEN))?.status).toBe(400);
  expect((await handleRouter(req("POST", "/api/router/confirm", undefined, { id: body.id, action: "nope" }), url("/api/router/confirm"), TOKEN))?.status).toBe(400);
});

test("status counts rows and never carries their contents", async () => {
  freshCollect();
  await handleRouter(req("POST", "/api/router", undefined, { text: "secret words here" }), url("/api/router"), TOKEN, deps);
  const s = (await (await handleRouter(req("GET", "/api/router/status"), url("/api/router/status"), TOKEN, { post: deps.post }))!.json()) as Record<string, unknown>;
  expect(Object.keys(s).sort()).toEqual("ok up lastError p50Ms lastAt rows".split(" ").sort());
  expect(typeof s.rows).toBe("number");
  expect(JSON.stringify(s)).not.toInclude("secret words");
});
