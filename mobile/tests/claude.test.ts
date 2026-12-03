import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleSessions } from "../session-routes.ts";
import { claudeSessForCwd, findClaudeSession, listClaudeSessions, sessionCost } from "../claude-sessions.ts";
import { parseClaudeLine } from "../claude-transcript.ts";
import { claudeTokenTotals, parseUsageLine, readClaudeUsage, spreadCost } from "../claude-usage.ts";
import { buildTokenReport } from "../token-stats.ts";

const root = mkdtempSync(join(tmpdir(), "claude-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const asst = (id: string, ts: string, output: number, blocks: unknown[] = [{ type: "text", text: "hi" }], extra: object = {}) =>
  JSON.stringify({ type: "assistant", uuid: `u-${id}-${output}`, timestamp: ts, cwd: "/home/u/proj", message: { id, model: "claude-sonnet", usage: { input_tokens: 5, output_tokens: output, cache_read_input_tokens: 100, cache_creation_input_tokens: 20 }, content: blocks }, ...extra });
const user = (text: unknown, extra: object = {}) => JSON.stringify({ type: "user", uuid: "uu", timestamp: "2026-12-02T10:00:00Z", cwd: "/home/u/proj", message: { content: text }, ...extra });

mkdirSync(join(root, "projects", "-home-u-proj"), { recursive: true });
writeFileSync(
  join(root, "projects", "-home-u-proj", `${ID_A}.jsonl`),
  [user("Fix the login bug\nmore"), asst("msg_1", "2026-12-02T10:00:01Z", 10), asst("msg_1", "2026-12-02T10:00:02Z", 40), asst("msg_2", "2026-12-02T10:00:09Z", 7), JSON.stringify({ type: "ai-title", aiTitle: "Login bug", sessionId: ID_A }), JSON.stringify({ type: "cost-state", totalCostUSD: 1, sessionId: ID_A }), JSON.stringify({ type: "cost-state", totalCostUSD: 2, sessionId: ID_A })].join("\n") + "\n",
);
// A resumed session repeats msg_1.
writeFileSync(join(root, "projects", "-home-u-proj", `${ID_B}.jsonl`), [user("<command-name>/clear</command-name>"), user("Second"), asst("msg_1", "2026-12-02T10:00:02Z", 40)].join("\n") + "\n");

describe("claude sessions", () => {
  test("lists newest first with the AI title, falling back to the first real prompt", () => {
    const s = listClaudeSessions(10, root);
    expect(s).toHaveLength(2);
    const a = s.find((x) => x.id === ID_A)!;
    expect(a).toMatchObject({ title: "Login bug", project: "proj", cwd: "/home/u/proj", agent: "claude" });
    expect(s.find((x) => x.id === ID_B)!.title).toBe("Second");
    expect(a.cost).toBe(2); // the last cost-state wins
    expect(s.find((x) => x.id === ID_B)!.cost).toBe(0);
  });

  test("lookup takes only UUIDs and maps a directory to its newest session", () => {
    expect(findClaudeSession("../etc/passwd", root)).toBeNull();
    expect(findClaudeSession(ID_A, root)?.file).toContain(`${ID_A}.jsonl`);
    expect(claudeSessForCwd(listClaudeSessions(10, root), "/home/u/proj")).not.toBeNull();
    expect(claudeSessForCwd(listClaudeSessions(10, root), "/nope")).toBeNull();
  });
});

describe("claude transcript lines", () => {
  test("keeps the person's words and tool calls, drops injected turns, thinking and sidechains", () => {
    expect(parseClaudeLine(user("Fix it")).map((e) => [e.kind, e.text])).toEqual([["user", "Fix it"]]);
    expect(parseClaudeLine(user("<system-reminder>x</system-reminder>"))).toEqual([]);
    expect(parseClaudeLine(user("meta", { isMeta: true }))).toEqual([]);
    const blocks = [{ type: "thinking", thinking: "hm" }, { type: "text", text: "Looking" }, { type: "tool_use", name: "Bash", input: { command: "ls  -la" } }];
    expect(parseClaudeLine(asst("m", "t", 1, blocks)).map((e) => [e.kind, e.text, e.tool])).toEqual([["assistant", "Looking", undefined], ["tool", "Bash: ls -la", "Bash"]]);
    expect(parseClaudeLine(asst("m", "t", 1, blocks, { isSidechain: true }))).toEqual([]);
    expect(parseClaudeLine(user([{ type: "tool_result", content: [{ type: "text", text: "out" }] }]))[0]).toMatchObject({ kind: "result", text: "out" });
    expect(parseClaudeLine('{"type":"attachment"}')).toEqual([]);
  });
});

describe("claude usage", () => {
  test("a line without usage or a synthetic message is not a request", () => {
    expect(parseUsageLine(user("x"))).toBeNull();
    expect(parseUsageLine(asst("m", "2026-12-02T10:00:00Z", 1).replace("claude-sonnet", "<synthetic>"))).toBeNull();
  });

  test("counts each message id once: last streamed line wins, resumed copies are dropped", async () => {
    const rows = await readClaudeUsage(root);
    expect(rows).toHaveLength(2);
    const r = buildTokenReport("claude", "all", rows, Date.parse("2026-12-03T00:00:00Z"));
    expect(r.overall).toMatchObject({ requests: 2, input: 10, output: 47, cacheRead: 200, cacheWrite: 40 });
    expect(r.byFolder[0]!.name).toBe("proj");
    expect(r.overall.cacheRate).toBeCloseTo(200 / 250);
  });

  test("a session's recorded cost is the last cost-state, spread over its requests by weight", async () => {
    expect(sessionCost('{"type":"cost-state","totalCostUSD":1.5}\n{"type":"cost-state","totalCostUSD":2.5,"x":1}\n')).toBe(2.5);
    expect(sessionCost('{"type":"user"}\n')).toBe(0);
    const rows = [
      { key: "a", ts: 1, model: "m", project: "p", input: 0, output: 100, cacheRead: 0, cacheWrite: 0 },
      { key: "b", ts: 2, model: "m", project: "p", input: 0, output: 300, cacheRead: 0, cacheWrite: 0 },
    ];
    spreadCost(rows, 4);
    expect(rows.map((r) => (r as { cost?: number }).cost)).toEqual([1, 3]);
    const noBill = [{ key: "a", ts: 1, model: "m", project: "p", input: 1, output: 1, cacheRead: 0 }];
    spreadCost(noBill, 0);
    expect((noBill[0] as { cost?: number }).cost).toBeUndefined();
  });

  test("cost survives the report and stays within the requested range", async () => {
    const rows = await readClaudeUsage(root);
    const r = buildTokenReport("claude", "all", rows, Date.parse("2026-12-03T00:00:00Z"));
    expect(r.overall.cost).toBeCloseTo(2);
    expect(r.byModel[0]!.cost).toBeCloseTo(2);
    expect(r.series.reduce((n, x) => n + x.cost, 0)).toBeCloseTo(2);
    expect(buildTokenReport("claude", "today", rows, Date.parse("2026-12-20T00:00:00Z")).overall.cost).toBe(0);
  });
});

describe("claudeTokenTotals", () => {
  test("sums each session file's own requests: input, output, cache read and write", async () => {
    const t = await claudeTokenTotals(root);
    // msg_1 final (5+40+100+20) and msg_2 (5+7+100+20); the resumed copy counts in its own file.
    expect(t.get(ID_A)).toBe(165 + 132);
    expect(t.get(ID_B)).toBe(165);
  });
});

describe("claude session route", () => {
  test("a session page carries the session's recorded cost and token total", async () => {
    const saved = process.env.CLAUDE_DIR;
    process.env.CLAUDE_DIR = root;
    try {
      const path = `/api/sessions/${ID_A}?limit=5`;
      const res = await handleSessions(new Request(`http://x${path}`, { headers: { authorization: "Bearer t" } }), new URL(`http://x${path}`), "t");
      const body = (await res!.json()) as { agent: string; totals: { cost: number | null; tokens: number } };
      expect(body.agent).toBe("claude");
      expect(body.totals).toEqual({ cost: 2, tokens: 165 + 132 });
    } finally {
      if (saved === undefined) delete process.env.CLAUDE_DIR;
      else process.env.CLAUDE_DIR = saved;
    }
  });
});
