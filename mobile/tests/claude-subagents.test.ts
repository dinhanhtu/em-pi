import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleClaudeImage } from "../claude-images.ts";
import { claudeChildren, findClaudeSession, listClaudeSessions } from "../claude-sessions.ts";
import { childId, parseChildId, subagentFiles } from "../claude-subagents.ts";
import { claudeLineParser } from "../claude-transcript.ts";
import { claudeTokenTotals } from "../claude-usage.ts";
import { handleSessions } from "../session-routes.ts";

const root = mkdtempSync(join(tmpdir(), "claude-sub-"));
const saved = process.env.CLAUDE_DIR;
const PARENT = "44444444-4444-4444-8444-444444444444";
const OTHER = "55555555-5555-4555-8555-555555555555";
const A1 = "a1b2c3d4e5f60718";
const A2 = "99999999-9999-9999-9999-999999999001";
const proj = join(root, "projects", "-home-u-proj");
const sub = join(proj, PARENT, "subagents");

const asst = (id: string, output: number, text: string, extra: object = {}) =>
  JSON.stringify({ type: "assistant", uuid: `u-${id}`, timestamp: "2026-12-02T10:00:01Z", cwd: "/home/u/proj", message: { id, model: "claude-sonnet", usage: { input_tokens: 1, output_tokens: output, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, content: [{ type: "text", text }] }, ...extra });
const user = (text: string, extra: object = {}) => JSON.stringify({ type: "user", uuid: `uu-${text.length}`, timestamp: "2026-12-02T10:00:00Z", cwd: "/home/u/proj", message: { content: text }, ...extra });
const side = { isSidechain: true };

beforeAll(() => {
  process.env.CLAUDE_DIR = root;
  mkdirSync(sub, { recursive: true });
  writeFileSync(join(proj, `${PARENT}.jsonl`), [user("Plan it"), asst("m1", 100, "Delegating"), JSON.stringify({ type: "cost-state", totalCostUSD: 3 })].join("\n") + "\n");
  writeFileSync(join(proj, `${OTHER}.jsonl`), [user("No helpers"), asst("m9", 7, "ok")].join("\n") + "\n");
  // Every line of a sub-agent trace is a sidechain line.
  writeFileSync(join(sub, `agent-${A1}.jsonl`), [user("Survey the code", side), asst("s1", 40, "Found three modules", side)].join("\n") + "\n");
  writeFileSync(join(sub, `agent-${A1}.meta.json`), JSON.stringify({ agentType: "Explore", description: "Survey modules", toolUseId: "toolu_1" }));
  writeFileSync(join(sub, `agent-${A2}.jsonl`), [user("Check tests", side), asst("s2", 10, "Tests pass", side)].join("\n") + "\n");
  writeFileSync(join(sub, "agent-..%2Fevil.jsonl"), "{}\n"); // not an agent id: ignored
  writeFileSync(join(sub, "notes.txt"), "x");
});
afterAll(() => {
  if (saved === undefined) delete process.env.CLAUDE_DIR;
  else process.env.CLAUDE_DIR = saved;
  rmSync(root, { recursive: true, force: true });
});

describe("claude sub-agents", () => {
  test("ids: only a session uuid plus a safe agent id name a sub-agent", () => {
    expect(parseChildId(childId(PARENT, A1))).toEqual({ parent: PARENT, agentId: A1 });
    for (const bad of [`${PARENT}--../x`, `${PARENT}--a/b`, `${PARENT}--`, `${PARENT}--ab`, `nope--${A1}`, `${PARENT}${A1}`]) expect(parseChildId(bad)).toBeNull();
    expect(findClaudeSession(`${PARENT}--../../x`, root)).toBeNull();
  });

  test("agent transcripts are found beside the session, with their manifest; strays are ignored", () => {
    const files = subagentFiles(join(proj, `${PARENT}.jsonl`), PARENT);
    expect(files.map((f) => f.agentId).sort()).toEqual([A2, A1].sort());
    expect(files.find((f) => f.agentId === A1)).toMatchObject({ agentType: "Explore", description: "Survey modules" });
    expect(files.find((f) => f.agentId === A2)).toMatchObject({ agentType: "", description: "" }); // no manifest
  });

  test("they nest under their session in the list, named by their task; others have none", () => {
    const list = listClaudeSessions(10, root);
    const parent = list.find((s) => s.id === PARENT)!;
    const named = parent.children!.find((c) => c.id === childId(PARENT, A1))!;
    expect(named).toMatchObject({ title: "Survey modules", agentName: "Explore", parent: PARENT, agent: "claude" });
    expect(parent.children!.find((c) => c.id === childId(PARENT, A2))).toMatchObject({ title: "Check tests", agentName: "sub-agent" });
    expect(list.find((s) => s.id === OTHER)!.children).toBeUndefined();
    expect(list.map((s) => s.id)).not.toContain(childId(PARENT, A1)); // not listed on its own
    expect(claudeChildren(PARENT, root)).toHaveLength(2);
  });

  test("the limit cuts older sessions, but one that has sub-agents always stays", () => {
    const OLD = "77777777-7777-4777-8777-777777777777";
    const day = (n: number) => new Date(Date.UTC(2026, 10, n));
    writeFileSync(join(proj, `${OLD}.jsonl`), user("Ancient") + "\n");
    utimesSync(join(proj, `${OLD}.jsonl`), day(1), day(1));
    utimesSync(join(proj, `${PARENT}.jsonl`), day(5), day(5));
    utimesSync(join(proj, `${OTHER}.jsonl`), day(9), day(9));
    expect(listClaudeSessions(1, root).map((s) => s.id)).toEqual([OTHER, PARENT]);
    expect(listClaudeSessions(60, root).map((s) => s.id)).toContain(OLD);
    rmSync(join(proj, `${OLD}.jsonl`));
  });

  test("a sub-agent opens as a session whose transcript keeps its sidechain turns", async () => {
    const s = findClaudeSession(childId(PARENT, A1), root)!;
    expect(s.file).toContain(`agent-${A1}.jsonl`);
    const parse = claudeLineParser(childId(PARENT, A1));
    expect(parse(asst("s1", 40, "Found three modules", side)).map((e) => e.text)).toEqual(["Found three modules"]);
    expect(claudeLineParser(PARENT)(asst("s1", 40, "Found three modules", side))).toEqual([]); // main view still hides them
  });

  test("a session's token total includes its sub-agents, each also counted on its own", async () => {
    const t = await claudeTokenTotals(root);
    expect(t.get(childId(PARENT, A1))).toBe(41);
    expect(t.get(childId(PARENT, A2))).toBe(11);
    expect(t.get(PARENT)).toBe(101 + 41 + 11);
    expect(t.get(OTHER)).toBe(8);
  });

  test("the session page splits its total and lists them; a sub-agent's page names its parent", async () => {
    const get = async (path: string) => (await handleSessions(new Request(`http://x${path}`, { headers: { authorization: "Bearer t" } }), new URL(`http://x${path}`), "t"))!.json() as Promise<Record<string, any>>;
    const top = await get(`/api/sessions/${PARENT}?limit=5`);
    expect(top.totals).toEqual({ cost: 3, tokens: 153, own: 101, subagents: 52 });
    expect(top.children.map((c: { tokens: number }) => c.tokens).sort()).toEqual([11, 41]);
    const child = await get(`/api/sessions/${childId(PARENT, A1)}?limit=5`);
    expect(child).toMatchObject({ agent: "claude", agentName: "Explore", title: "Survey modules", parent: { id: PARENT }, totals: { tokens: 41 } });
    expect(child.entries.map((e: { text: string }) => e.text)).toEqual(["Survey the code", "Found three modules"]);
    expect((await get(`/api/sessions/${OTHER}?limit=5`)).totals).toEqual({ cost: 0, tokens: 8 });
  });

  test("images pasted into a sub-agent stream from its own file", async () => {
    const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]).toString("base64");
    const UU = "66666666-6666-4666-8666-666666666666";
    writeFileSync(join(sub, `agent-${A1}.jsonl`), JSON.stringify({ type: "user", uuid: UU, isSidechain: true, message: { content: [{ type: "image", source: { type: "base64", media_type: "image/png", data: PNG } }] } }) + "\n");
    const path = `/api/sessions/${childId(PARENT, A1)}/images/${UU}/0`;
    const res = await handleClaudeImage(new Request(`http://x${path}`, { headers: { authorization: "Bearer t" } }), new URL(`http://x${path}`), "t");
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-type")).toBe("image/png");
  });
});
