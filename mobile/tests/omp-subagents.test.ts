import { Database } from "bun:sqlite";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nestSubs } from "../nest.ts";
import { listOmpSessions, ompSubagents, parseOmpChildId, resolveOmpChild } from "../omp-subagents.ts";
import { handleSessions } from "../session-routes.ts";

const root = mkdtempSync(join(tmpdir(), "omp-sub-"));
const saved = { dir: process.env.OMP_SESSIONS_DIR, db: process.env.OMP_STATS_DB, claude: process.env.CLAUDE_DIR, agy: process.env.AGY_DIR };
const TOP = "01a0c1fd-8790-74ec-89f8-dfce4b83a7f3";
const PLAIN = "01a0c1fe-8790-74ec-89f8-dfce4b83a7f4";
const OLD = "01a0c1ff-8790-74ec-89f8-dfce4b83a7f5";
const proj = join(root, "-Develop-app");
const top = join(proj, `2026-09-21T03-23-33-136Z_${TOP}.jsonl`);
const dir = top.replace(/\.jsonl$/, "");

const session = (id: string, title = "") => [JSON.stringify({ type: "title", title }), JSON.stringify({ type: "session", id, cwd: "/home/u/app", title })].join("\n") + "\n";
const msg = (text: string) => JSON.stringify({ type: "message", id: `m-${text.length}`, timestamp: "2026-12-03T00:00:00Z", message: { role: "user", content: [{ type: "text", text }] } }) + "\n";

beforeAll(() => {
  Object.assign(process.env, { OMP_SESSIONS_DIR: root, OMP_STATS_DB: join(root, "stats.db"), CLAUDE_DIR: join(root, "nope"), AGY_DIR: join(root, "nope") });
  mkdirSync(join(dir, "batch"), { recursive: true });
  writeFileSync(top, session(TOP, "Main work"));
  writeFileSync(join(dir, "FEScout.jsonl"), session("11111111-0000-4000-8000-000000000001") + msg("Scout the front end"));
  writeFileSync(join(dir, "BEScout.jsonl"), session("11111111-0000-4000-8000-000000000002"));
  writeFileSync(join(dir, "batch.jsonl"), session("11111111-0000-4000-8000-000000000003"));
  writeFileSync(join(dir, "batch", "batch.Worker.jsonl"), session("11111111-0000-4000-8000-000000000004"));
  writeFileSync(join(dir, "42.bash.log"), "noise");
  writeFileSync(join(dir, "..evil.txt"), "x");
  writeFileSync(join(proj, `2026-09-22T00-00-00-000Z_${PLAIN}.jsonl`), session(PLAIN, "No helpers"));
  writeFileSync(join(proj, `2025-01-01T00-00-00-000Z_${OLD}.jsonl`), session(OLD, "Ancient"));
  utimesSync(join(proj, `2025-01-01T00-00-00-000Z_${OLD}.jsonl`), new Date("2025-01-01"), new Date("2025-01-01"));
  utimesSync(top, new Date("2026-01-01"), new Date("2026-01-01"));
  const db = new Database(join(root, "stats.db"));
  db.run("CREATE TABLE messages (session_file TEXT, cost_total REAL, input_tokens INT, output_tokens INT, cache_read_tokens INT, cache_write_tokens INT)");
  const add = (f: string, cost: number, tokens: number) => db.run("INSERT INTO messages VALUES (?, ?, ?, 0, 0, 0)", [f, cost, tokens]);
  add(top, 1, 100);
  add(join(dir, "FEScout.jsonl"), 0.5, 40);
  add(join(dir, "batch.jsonl"), 0.25, 10);
  add(join(dir, "batch", "batch.Worker.jsonl"), 0.25, 5);
  db.close();
});
afterAll(() => {
  for (const [k, v] of Object.entries({ OMP_SESSIONS_DIR: saved.dir, OMP_STATS_DB: saved.db, CLAUDE_DIR: saved.claude, AGY_DIR: saved.agy })) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(root, { recursive: true, force: true });
});

const get = async (path: string) => (await handleSessions(new Request(`http://x${path}`, { headers: { authorization: "Bearer t" } }), new URL(`http://x${path}`), "t"))!.json() as Promise<Record<string, any>>;

describe("omp sub-agents", () => {
  test("ids: a session uuid plus safe names; nothing that could leave the directory", () => {
    expect(parseOmpChildId(`${TOP}--batch~batch.Worker`)).toEqual({ uuid: TOP, segs: ["batch", "batch.Worker"] });
    for (const bad of [`${TOP}--..`, `${TOP}--../x`, `${TOP}--a/b`, `${TOP}--`, `${TOP}--a~..`, `x--FEScout`, `${TOP}FEScout`, `${TOP}--.hidden`]) expect(parseOmpChildId(bad)).toBeNull();
    expect(resolveOmpChild(`${TOP}--nope`)).toBeNull();
  });

  test("a session's directory lists every sub-agent below it, nested ones with their delegating parent", () => {
    const subs = ompSubagents(top, TOP);
    expect(subs.map((s) => s.name).sort()).toEqual(["BEScout", "FEScout", "batch", "batch.Worker"]);
    const worker = subs.find((s) => s.name === "batch.Worker")!;
    expect(worker).toMatchObject({ id: `${TOP}--batch~batch.Worker`, parent: `${TOP}--batch` });
    expect(subs.find((s) => s.name === "FEScout")!.parent).toBe(TOP);
    expect(resolveOmpChild(worker.id)).toMatchObject({ name: "batch.Worker", parent: `${TOP}--batch`, uuid: TOP });
  });

  test("nesting puts each under its delegating parent, and an orphan at the top", () => {
    type N = { id: string; parent?: string; children?: N[] };
    const row = (id: string, parent?: string): N => ({ id, parent });
    expect(nestSubs([row("a", "root"), row("b", "a"), row("c", "gone")], "root")).toEqual([{ id: "a", parent: "root", children: [{ id: "b", parent: "a" }] }, row("c", "gone")]);
    expect(nestSubs([], "root")).toEqual([]);
  });

  test("they nest in the list and an older session with sub-agents survives the limit", async () => {
    const list = await listOmpSessions(1, root);
    const ids = list.map((s) => s.id);
    expect(ids).toEqual([PLAIN, TOP]); // newest, then the older one that has sub-agents; OLD is cut
    const kids = list.find((s) => s.id === TOP)!.children!;
    expect(kids.map((c) => c.title).sort()).toEqual(["BEScout", "FEScout", "batch"]); // batch.Worker is below batch
    expect(kids.find((c) => c.title === "batch")!.children!.map((c) => c.title)).toEqual(["batch.Worker"]);
    expect(list.find((s) => s.id === PLAIN)!.children).toBeUndefined();
    expect((await listOmpSessions(60, root)).map((s) => s.id)).toContain(OLD);
  });

  test("the list route carries each sub-agent's tokens and no file paths", async () => {
    const rows = ((await get("/api/sessions?agent=omp&limit=1")).sessions as any[]);
    const t = rows.find((r) => r.id === TOP);
    expect(t).toMatchObject({ tokens: 155, cost: 2 });
    expect(JSON.stringify(rows)).not.toContain(root);
    expect(t.children.find((c: any) => c.title === "FEScout")).toMatchObject({ tokens: 40, cost: 0.5, parent: TOP, agent: "omp" });
  });

  test("the session page splits tokens; a sub-agent's page names its parent and shows its transcript", async () => {
    const page = await get(`/api/sessions/${TOP}?limit=5`);
    expect(page.totals).toMatchObject({ tokens: 155, own: 100, subagents: 55 });
    expect(page.children).toHaveLength(3);
    expect(page.children.find((c: any) => c.title === "batch").children[0]).toMatchObject({ title: "batch.Worker", tokens: 5 });
    const child = await get(`/api/sessions/${TOP}--FEScout?limit=5`);
    expect(child).toMatchObject({ agent: "omp", title: "FEScout", project: "app", parent: { id: TOP, title: "Main work" }, totals: { tokens: 40 } });
    expect(child.entries.map((e: any) => e.text)).toEqual(["Scout the front end"]);
    const batch = await get(`/api/sessions/${TOP}--batch?limit=5`);
    expect(batch.totals).toMatchObject({ tokens: 15, own: 10, subagents: 5 });
    expect(batch.children.map((c: any) => c.title)).toEqual(["batch.Worker"]);
    const worker = await get(`/api/sessions/${TOP}--batch~batch.Worker?limit=5`);
    expect(worker.parent).toEqual({ id: `${TOP}--batch`, title: "batch" });
    expect((await get(`/api/sessions/${encodeURIComponent(`${TOP}--../x`)}`)).ok).toBe(false);
  });
});
