import { Database } from "bun:sqlite";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agySessForCwd, findAgyConversation, listAgySessions, transcriptPath } from "../agy-sessions.ts";
import { agyLineParser, renderAgyEntry } from "../agy-transcript.ts";
import { handleSessions } from "../session-routes.ts";
import { readPage } from "../transcript.ts";

const CONV_A = "aa000001-0000-4000-8000-000000000001"; // main conversation with transcript
const CONV_SUB = "aa000002-0000-4000-8000-000000000002"; // sub-agent (parent set)
const CONV_NO_T = "aa000003-0000-4000-8000-000000000003"; // no transcript file
const parseAgyLine = agyLineParser(CONV_A);

let root = "";
let transcriptA = "";
let expectedIds: string[] = [];

// Generate a multi-MB agy transcript with all five step types.
function bigAgySession(): { lines: string[]; ids: string[] } {
  const ids: string[] = [];
  const lines: string[] = [];
  for (let i = 0; i < 100; i++) {
    const si = i * 4;
    // USER_INPUT with wrapped content
    lines.push(JSON.stringify({ step_index: si, type: "USER_INPUT", source: "USER_EXPLICIT", status: "DONE", created_at: "2026-12-01T00:00:00Z", content: `<USER_REQUEST>\nquestion ${i} ` + "q".repeat(10000) + `\n</USER_REQUEST>\n<ADDITIONAL_METADATA>meta</ADDITIONAL_METADATA>` }));
    ids.push(`${si}:0`);
    // PLANNER_RESPONSE: content + JSON-encoded-arg tool call
    lines.push(JSON.stringify({ step_index: si + 1, type: "PLANNER_RESPONSE", source: "MODEL", status: "DONE", created_at: "2026-12-01T00:00:00Z", content: `Answer ${i}`, tool_calls: [{ name: "read_file", args: { Path: `"/some/path/${i}.ts"` } }] }));
    ids.push(`${si + 1}:0`, `${si + 1}:1`);
    // GENERIC with duplicated Created/Completed headers
    lines.push(JSON.stringify({ step_index: si + 2, type: "GENERIC", source: "SYSTEM", status: "DONE", created_at: "2026-12-01T00:00:00Z", content: `Created At: 2026-12-01T00:00:00Z\nCompleted At: 2026-12-01T00:00:00Z\nCreated At: 2026-12-01T00:00:00Z\nCompleted At: 2026-12-01T00:00:00Z\nResult ${i}`, truncated_fields: [] }));
    ids.push(`${si + 2}:0`);
    // SYSTEM_MESSAGE — renders nothing
    lines.push(JSON.stringify({ step_index: si + 3, type: "SYSTEM_MESSAGE", source: "SYSTEM", status: "DONE", created_at: "2026-12-01T00:00:00Z", content: "system reminder" }));
  }
  // CHECKPOINT at the end
  lines.push(JSON.stringify({ step_index: 400, type: "CHECKPOINT", source: "SYSTEM", status: "DONE", created_at: "2026-12-01T00:00:00Z", content: "compaction summary", input_tokens: 0, cache_read_tokens: 0, output_tokens: 0, truncated_fields: [] }));
  ids.push("400:0");
  return { lines, ids };
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "em-pi-agy-"));
  process.env.AGY_DIR = root;
  process.env.CLAUDE_DIR = root; // no projects/ here: keeps the real ~/.claude out of the merged list

  // Create SQLite DB with test rows
  const db = new Database(join(root, "conversation_summaries.db"));
  db.run(`CREATE TABLE conversation_summaries (conversation_id TEXT, title TEXT NOT NULL DEFAULT "", last_modified_time TEXT NOT NULL, workspace_uris TEXT NOT NULL, parent_conversation_id TEXT NOT NULL DEFAULT "", step_count INTEGER NOT NULL DEFAULT 0, agent_name TEXT NOT NULL DEFAULT "", preview TEXT NOT NULL DEFAULT "")`);
  db.run(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [CONV_A, "\uF115 Agy Project One", "2026-12-02 10:00:00.000000000+00:00", JSON.stringify(["file:///home/u/agy-proj"]), "", 400, "", ""]);
  db.run(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [CONV_SUB, "Sub Agent Work", "2026-12-02 11:00:00.000000000+00:00", JSON.stringify(["file:///home/u/agy-proj"]), CONV_A, 10, "research", "Sub Agent Preview"]);
  db.run(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [CONV_NO_T, "No Transcript", "2026-12-02 09:00:00.000000000+00:00", JSON.stringify(["file:///home/u/other"]), "", 5, "", ""]);
  db.close();

  // Create transcript for CONV_A
  const logsDir = join(root, "brain", CONV_A, ".system_generated", "logs");
  mkdirSync(logsDir, { recursive: true });
  transcriptA = join(logsDir, "transcript.jsonl");
  const { lines, ids } = bigAgySession();
  expectedIds = ids;
  writeFileSync(transcriptA, lines.join("\n") + "\n");

  // Brain dir for CONV_SUB (transcript exists for sub-agent reads)
  const subLogsDir = join(root, "brain", CONV_SUB, ".system_generated", "logs");
  mkdirSync(subLogsDir, { recursive: true });
  writeFileSync(join(subLogsDir, "transcript.jsonl"), JSON.stringify({ step_index: 0, type: "USER_INPUT", source: "USER_EXPLICIT", status: "DONE", created_at: "2026-12-02T11:00:00Z", content: "<USER_REQUEST>\nhelp\n</USER_REQUEST>" }) + "\n");
});

afterAll(() => {
  delete process.env.AGY_DIR;
  delete process.env.CLAUDE_DIR;
});

describe("renderAgyEntry", () => {
  test("USER_INPUT extracts text from USER_REQUEST wrapper", () => {
    const [e] = renderAgyEntry({ step_index: 0, type: "USER_INPUT", created_at: "t", content: "<USER_REQUEST>\nhello world\n</USER_REQUEST>\n<ADDITIONAL_METADATA>meta</ADDITIONAL_METADATA>" });
    expect(e).toMatchObject({ kind: "user", text: "hello world" });
  });
  test("PLANNER_RESPONSE produces assistant + tool entries; JSON-encoded path is unwrapped", () => {
    const es = renderAgyEntry({ step_index: 1, type: "PLANNER_RESPONSE", created_at: "t", content: "Done.", tool_calls: [{ name: "read_file", args: { Path: '"/home/u/file.ts"' } }] });
    expect(es.map((e) => [e.kind, e.text])).toEqual([["assistant", "Done."], ["tool", "read_file: /home/u/file.ts"]]);
  });
  test("GENERIC strips duplicated Created/Completed header lines", () => {
    const [e] = renderAgyEntry({ step_index: 2, type: "GENERIC", created_at: "t", content: "Created At: 2026-01-01T00:00:00Z\nCompleted At: 2026-01-01T00:00:00Z\nCreated At: 2026-01-01T00:00:00Z\nCompleted At: 2026-01-01T00:00:00Z\nActual result" });
    expect(e).toMatchObject({ kind: "result", text: "Actual result" });
  });
  test("SYSTEM_MESSAGE renders nothing", () => {
    expect(renderAgyEntry({ step_index: 3, type: "SYSTEM_MESSAGE", created_at: "t", content: "reminder" })).toEqual([]);
  });
  test("CHECKPOINT renders a marker", () => {
    expect(renderAgyEntry({ step_index: 4, type: "CHECKPOINT", created_at: "t" })[0]).toMatchObject({ kind: "marker", text: "context compacted" });
  });
  test("long result is truncated", () => {
    const [e] = renderAgyEntry({ step_index: 5, type: "GENERIC", created_at: "t", content: "R".repeat(1000) });
    expect(e!.text.length).toBe(600);
    expect(e!.truncated).toBe(true);
  });
});

describe("readPage with agy parser", () => {
  test("pages back through multi-MB file with no gaps or duplicates", async () => {
    const seen: string[] = [];
    let cursor: number | undefined;
    let pages = 0;
    for (;;) {
      const page = await readPage(transcriptA, cursor, 25, parseAgyLine);
      seen.unshift(...page.entries.map((e) => e.id));
      pages++;
      if (page.cursor === null) break;
      cursor = page.cursor;
    }
    expect(seen).toEqual(expectedIds);
    expect(pages).toBeGreaterThan(5);
  });
  test("first page is newest entries in chronological order", async () => {
    const page = await readPage(transcriptA, undefined, 5, parseAgyLine);
    expect(page.entries.map((e) => e.id)).toEqual(expectedIds.slice(-5));
    expect(page.cursor).not.toBeNull();
  });
});

describe("listAgySessions / findAgyConversation", () => {
  test("lists only non-sub-agent conversations that have a transcript", () => {
    const sessions = listAgySessions(60, root);
    const ids = sessions.map((s) => s.id);
    expect(ids).toContain(CONV_A);
    expect(ids).not.toContain(CONV_SUB); // sub-agent hidden from list
    expect(ids).not.toContain(CONV_NO_T); // no transcript
    expect(sessions[0]!.project).toBe("agy-proj");
    expect(sessions[0]!.title).toBe("Agy Project One"); // stripped glyph
  });
  test("an untitled conversation is named by its preview", () => {
    const db = new Database(join(root, "conversation_summaries.db"));
    db.run(`UPDATE conversation_summaries SET title = '', preview = 'What it was about' WHERE conversation_id = ?`, [CONV_SUB]);
    db.close();
    expect(findAgyConversation(CONV_SUB, root)?.title).toBe("What it was about");
  });
  test("sub-agents nest under their parent, not in the top-level list", () => {
    const top = listAgySessions(60, root).find((s) => s.id === CONV_A)!;
    expect(top.children?.map((c) => [c.id, c.agentName, c.parent])).toEqual([[CONV_SUB, "research", CONV_A]]);
    expect(top.parent).toBeUndefined();
  });
  test("a sub-agent without a transcript is not listed under its parent", () => {
    const db = new Database(join(root, "conversation_summaries.db"));
    db.run(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, ["aa000004-0000-4000-8000-000000000004", "Ghost", "2026-12-02 12:00:00.000000000+00:00", "[]", CONV_A, 1, "self", ""]);
    db.close();
    expect(listAgySessions(60, root).find((s) => s.id === CONV_A)!.children?.map((c) => c.id)).toEqual([CONV_SUB]);
  });
  test("the limit cuts older conversations, but one that has sub-agents always stays", () => {
    const NEW = "aa000005-0000-4000-8000-000000000005";
    const OLD = "aa000006-0000-4000-8000-000000000006";
    const db = new Database(join(root, "conversation_summaries.db"));
    for (const [id, at] of [[NEW, "2026-12-05"], [OLD, "2026-11-01"]] as const) {
      db.run(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, id, `${at} 10:00:00.000000000+00:00`, "[]", "", 1, "", ""]);
      mkdirSync(join(root, "brain", id, ".system_generated", "logs"), { recursive: true });
      writeFileSync(join(root, "brain", id, ".system_generated", "logs", "transcript.jsonl"), "{}\n");
    }
    db.close();
    // CONV_A (has a sub-agent) is older than NEW; OLD is older than both and has none.
    expect(listAgySessions(1, root).map((s) => s.id)).toEqual([NEW, CONV_A]);
    expect(listAgySessions(60, root).map((s) => s.id)).toContain(OLD);
    const del = new Database(join(root, "conversation_summaries.db"));
    del.run(`DELETE FROM conversation_summaries WHERE conversation_id IN (?, ?)`, [NEW, OLD]);
    del.close();
  });
  test("findAgyConversation returns sub-agents for transcript reads", () => {
    const sub = findAgyConversation(CONV_SUB, root);
    expect(sub?.id).toBe(CONV_SUB);
    expect(sub?.parent).toBe(CONV_A);
  });
  test("findAgyConversation rejects bad UUIDs", () => {
    expect(findAgyConversation("../../etc/passwd", root)).toBeNull();
    expect(findAgyConversation("not-a-uuid", root)).toBeNull();
  });
  test("missing AGY_DIR returns empty list without throwing", () => {
    expect(listAgySessions(60, "/tmp/__nonexistent_agy_dir__")).toEqual([]);
  });
});

describe("agySessForCwd pure function", () => {
  test("returns newest session matching cwd", () => {
    const sessions = listAgySessions(60, root);
    const found = agySessForCwd(sessions, "/home/u/agy-proj");
    expect(found?.id).toBe(CONV_A);
  });
  test("returns null for unmatched cwd", () => {
    expect(agySessForCwd(listAgySessions(60, root), "/nonexistent")).toBeNull();
  });
});

describe("agy session routes", () => {
  const req = (path: string, headers: Record<string, string> = {}) => new Request(`http://x${path}`, { headers });
  const get = (path: string, token: string | null, auth = true) =>
    handleSessions(req(path, auth && token ? { authorization: `Bearer ${token}` } : {}), new URL(`http://x${path}`), token);

  test("merged list includes agent field and both sources", async () => {
    type ListResp = { ok: boolean; sessions: { id: string; agent: string; project: string }[] };
    const resp = (await (await get("/api/sessions?limit=100", "t"))!.json()) as ListResp;
    expect(resp.ok).toBe(true);
    const agyEntry = resp.sessions.find((s) => s.id === CONV_A);
    expect(agyEntry?.agent).toBe("agy");
    expect(agyEntry?.project).toBe("agy-proj");
    // omp sessions still present (from sibling test suite env var OMP_SESSIONS_DIR)
    expect(resp.sessions.every((s) => s.agent === "omp" || s.agent === "agy")).toBe(true);
  });

  test("agent=agy filter returns only agy sessions", async () => {
    type ListResp = { ok: boolean; sessions: { agent: string }[] };
    const resp = (await (await get("/api/sessions?agent=agy", "t"))!.json()) as ListResp;
    expect(resp.sessions.every((s) => s.agent === "agy")).toBe(true);
    expect(resp.sessions.some((s) => s.agent === "agy")).toBe(true);
  });

  test("transcript route works for agy session and pages with cursor", async () => {
    type Page = { ok: boolean; agent: string; project: string; entries: { id: string }[]; cursor: number | null };
    const first = (await (await get(`/api/sessions/${CONV_A}?limit=5`, "t"))!.json()) as Page;
    expect(first.ok).toBe(true);
    expect(first.agent).toBe("agy");
    expect(first.project).toBe("agy-proj");
    expect(first.entries).toHaveLength(5);
    const second = (await (await get(`/api/sessions/${CONV_A}?limit=5&before=${first.cursor}`, "t"))!.json()) as Page;
    expect(second.entries.length).toBeGreaterThanOrEqual(5);
    expect(second.entries.map((e) => e.id)).toEqual(expectedIds.slice(-5 - second.entries.length, -5));
  });

  test("sub-agent transcript is readable by id", async () => {
    type Page = { ok: boolean; agent: string };
    const resp = (await (await get(`/api/sessions/${CONV_SUB}`, "t"))!.json()) as Page;
    expect(resp.ok).toBe(true);
    expect(resp.agent).toBe("agy");
  });

  test("the list carries nested sub-agents with tokens; a sub-agent's page names its parent", async () => {
    type Row = { id: string; children?: { id: string; agentName?: string; tokens?: number }[] };
    const list = (await (await get("/api/sessions?agent=agy", "t"))!.json()) as { sessions: Row[] };
    expect(list.sessions.find((x) => x.id === CONV_A)?.children?.map((c) => [c.id, c.agentName, typeof c.tokens])).toEqual([[CONV_SUB, "research", "number"]]);
    const page = (await (await get(`/api/sessions/${CONV_SUB}`, "t"))!.json()) as { parent?: { id: string; title: string }; agentName?: string };
    expect(page).toMatchObject({ agentName: "research", parent: { id: CONV_A, title: "Agy Project One" } });
    const top = (await (await get(`/api/sessions/${CONV_A}?limit=5`, "t"))!.json()) as { parent?: unknown; children: { id: string; agentName?: string; tokens: number }[]; totals: { own?: number; subagents?: number } };
    expect(top.parent).toBeUndefined();
    // The session view nests its sub-agents and splits the total; a conversation with none has no split.
    expect(top.children.map((c) => [c.id, c.agentName, typeof c.tokens])).toEqual([[CONV_SUB, "research", "number"]]);
    expect(top.totals).toMatchObject({ own: expect.any(Number), subagents: expect.any(Number) });
    expect(page).not.toHaveProperty("totals.subagents");
  });

  test("unknown uuid returns 404", async () => {
    expect((await get(`/api/sessions/00000000-0000-4000-8000-000000000099`, "t"))?.status).toBe(404);
  });
});

describe("listing more than 200 conversations", () => {
  test("the limit is honoured past the old cap of 200", () => {
    const db = new Database(join(root, "conversation_summaries.db"));
    for (let i = 0; i < 230; i++) {
      const id = `bb${String(i).padStart(6, "0")}-0000-4000-8000-000000000000`;
      db.run(`INSERT INTO conversation_summaries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [id, `Bulk ${i}`, "2026-11-01 00:00:00.000000000+00:00", "[]", "", 1, "", ""]);
      const dir = join(root, "brain", id, ".system_generated", "logs");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "transcript.jsonl"), "\n");
    }
    db.close();
    expect(listAgySessions(1000, root).length).toBeGreaterThan(230);
    const some = listAgySessions(220, root).length; // a row without a transcript is dropped after the limit
    expect(some).toBeGreaterThan(200);
    expect(some).toBeLessThanOrEqual(220);
  });
});
