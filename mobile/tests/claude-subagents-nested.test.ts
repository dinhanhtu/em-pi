import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeChildren, findClaudeSession, listClaudeSessions } from "../claude-sessions.ts";
import { childId, spawners, subagentFiles } from "../claude-subagents.ts";
import { claudeTokenTotals, claudeUsage } from "../claude-usage.ts";
import { handleSessions } from "../session-routes.ts";

const root = mkdtempSync(join(tmpdir(), "claude-nest-"));
const saved = process.env.CLAUDE_DIR;
const SESSION = "88888888-8888-4888-8888-888888888888";
const proj = join(root, "projects", "-home-u-proj");
const sub = join(proj, SESSION, "subagents");
const [LEAD, WORKER, DEEP, SOLO] = ["a0000001lead", "a0000002worker", "a0000003deep", "a0000004solo"];

const line = (type: string, text: string, output: number, blocks: unknown[] = [], model = "claude-sonnet") =>
  JSON.stringify({ type, uuid: `u-${text.length}-${output}`, isSidechain: true, timestamp: "2026-12-02T10:00:00Z", cwd: "/home/u/proj", message: { id: `m-${text}`, model, usage: { input_tokens: 0, output_tokens: output, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, content: [{ type: "text", text }, ...blocks] } });
const toolCall = (id: string) => ({ type: "tool_use", id, name: "Agent", input: { description: "delegate" } });
const agent = (id: string, task: string, output: number, meta: object, calls: string[] = [], model?: string) => {
  writeFileSync(join(sub, `agent-${id}.jsonl`), line("assistant", task, output, calls.map(toolCall), model) + "\n");
  writeFileSync(join(sub, `agent-${id}.meta.json`), JSON.stringify({ agentType: "general-purpose", description: task, ...meta }));
};

beforeAll(() => {
  process.env.CLAUDE_DIR = root;
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(proj, `${SESSION}.jsonl`), line("assistant", "main", 100, [toolCall("toolu_lead"), toolCall("toolu_solo")]).replace('"isSidechain":true', '"isSidechain":false') + "\n" + JSON.stringify({ type: "cost-state", totalCostUSD: 8 }) + "\n");
  // LEAD is spawned by the session and spawns WORKER, which spawns DEEP; SOLO is spawned by the session.
  agent(LEAD, "Lead", 10, { toolUseId: "toolu_lead" }, ["toolu_worker"]);
  agent(WORKER, "Worker", 20, { toolUseId: "toolu_worker" }, ["toolu_deep"]);
  agent(DEEP, "Deep", 40, { toolUseId: "toolu_deep" }, [], "claude-haiku");
  agent(SOLO, "Solo", 5, { toolUseId: "toolu_solo" });
});
afterAll(() => {
  if (saved === undefined) delete process.env.CLAUDE_DIR;
  else process.env.CLAUDE_DIR = saved;
  rmSync(root, { recursive: true, force: true });
});

const get = async (path: string) => (await handleSessions(new Request(`http://x${path}`, { headers: { authorization: "Bearer t" } }), new URL(`http://x${path}`), "t"))!.json() as Promise<Record<string, any>>;

describe("nested claude sub-agents", () => {
  test("whoever's transcript made the tool call that started a sub-agent spawned it", () => {
    const by = spawners(subagentFiles(join(proj, `${SESSION}.jsonl`), SESSION));
    expect(Object.fromEntries(by)).toEqual({ [WORKER]: LEAD, [DEEP]: WORKER }); // LEAD and SOLO come from the session itself
    expect(spawners(subagentFiles(join(proj, `${SESSION}.jsonl`), SESSION).slice(0, 1)).size).toBe(0);
  });

  test("the list nests each under its spawner", () => {
    const kids = listClaudeSessions(10, root).find((s) => s.id === SESSION)!.children!;
    expect(kids.map((k) => k.title).sort()).toEqual(["Lead", "Solo"]);
    const lead = kids.find((k) => k.title === "Lead")!;
    expect(lead.children!.map((k) => k.title)).toEqual(["Worker"]);
    expect(lead.children![0]!.children!.map((k) => [k.title, k.parent])).toEqual([["Deep", childId(SESSION, WORKER)]]);
  });

  test("a sub-agent's page names the one that spawned it and lists what is below it", async () => {
    expect(findClaudeSession(childId(SESSION, DEEP), root)?.parent).toBe(childId(SESSION, WORKER));
    expect(claudeChildren(childId(SESSION, LEAD), root).map((s) => s.title).sort()).toEqual(["Deep", "Worker"]);
    expect(claudeChildren(childId(SESSION, SOLO), root)).toEqual([]);
    const worker = await get(`/api/sessions/${childId(SESSION, WORKER)}?limit=5`);
    expect(worker.parent).toMatchObject({ id: childId(SESSION, LEAD), title: "Lead" });
    expect(worker.children.map((c: any) => c.title)).toEqual(["Deep"]);
    expect(worker.totals).toMatchObject({ tokens: 60, own: 20, subagents: 40 });
  });

  test("each sub-agent names its own model, not those of what it spawned", async () => {
    const u = await claudeUsage(root);
    expect(u.get(childId(SESSION, LEAD))).toMatchObject({ model: "claude-sonnet", tokens: 70, output: 70 });
    expect(u.get(childId(SESSION, DEEP))).toMatchObject({ model: "claude-haiku", tokens: 40, output: 40 });
  });

  test("the session's recorded cost is shared out by weight, each sub-agent counting what it spawned", async () => {
    const u = await claudeUsage(root);
    // weights: session 500, Lead 50, Worker 100, Deep 200, Solo 25 (output x5); 875 in all
    expect(u.get(childId(SESSION, DEEP))).toMatchObject({ cost: (8 * 200) / 875, costEst: true });
    expect(u.get(childId(SESSION, LEAD))!.cost).toBeCloseTo((8 * 350) / 875);
    expect(u.get(childId(SESSION, SOLO))!.cost).toBeCloseTo((8 * 25) / 875);
    expect(u.get(SESSION)!.cost).toBeUndefined(); // the session keeps the cost it recorded
    const page = await get(`/api/sessions/${SESSION}?limit=5`);
    expect(page.totals.cost).toBe(8);
    const lead = page.children.find((c: any) => c.title === "Lead");
    expect(lead).toMatchObject({ costEst: true });
    expect(lead.cost).toBeCloseTo(3.2);
    const total = page.children.reduce((n: number, c: any) => n + c.cost, 0);
    expect(total).toBeLessThan(8); // never more than the session paid
  });

  test("tokens add up the tree: a sub-agent counts what it spawned, the session everything", async () => {
    const t = await claudeTokenTotals(root);
    expect(t.get(childId(SESSION, DEEP))).toBe(40);
    expect(t.get(childId(SESSION, WORKER))).toBe(60);
    expect(t.get(childId(SESSION, LEAD))).toBe(70);
    expect(t.get(childId(SESSION, SOLO))).toBe(5);
    expect(t.get(SESSION)).toBe(100 + 75);
    const top = await get(`/api/sessions/${SESSION}?limit=5`);
    expect(top.totals).toMatchObject({ tokens: 175, own: 100, subagents: 75 }); // Lead (70, with its descendants) + Solo (5)
  });
});
