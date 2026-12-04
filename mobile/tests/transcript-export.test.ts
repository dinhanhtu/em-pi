import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unclipped } from "../clip.ts";
import { handleSessions } from "../session-routes.ts";
import { exportMarkdown, whole } from "../transcript-export.ts";
import { parseLine, readPage } from "../transcript.ts";

const ID = "01a5aaaa-b309-7547-9f21-2257ddb40fae";
const root = mkdtempSync(join(tmpdir(), "em-pi-export-"));
const file = join(root, "-Develop-em", `2026-10-16T03-47-47-081Z_${ID}.jsonl`);
const msg = (id: string, role: string, content: unknown, extra: object = {}) =>
  JSON.stringify({ type: "message", id, timestamp: "2026-12-03T10:15:00Z", message: { role, content, ...extra } });
const text = (t: string) => [{ type: "text", text: t }];
const LONG = "long " + "w".repeat(9000) + " end";

beforeAll(() => {
  mkdirSync(join(root, "-Develop-em"));
  const lines = [JSON.stringify({ type: "session", id: ID, cwd: "/home/u/Develop/em", title: "Exporting" })];
  for (let i = 0; i < 150; i++) {
    lines.push(msg(`q${i}`, "user", text(i === 3 ? LONG : `question ${i}`)));
    lines.push(msg(`a${i}`, "assistant", [{ type: "thinking", thinking: "hidden plan" }, ...text(`answer ${i}`), { type: "toolCall", name: "bash", arguments: { command: `echo ${i}` } }]));
    lines.push(msg(`r${i}`, "toolResult", text("tool output"), { toolName: "bash" }));
  }
  writeFileSync(file, lines.join("\n") + "\n");
  process.env.OMP_SESSIONS_DIR = root;
});
afterAll(() => {
  delete process.env.OMP_SESSIONS_DIR;
  rmSync(root, { recursive: true, force: true });
});

const reader = (before?: number) => readPage(file, before, 100, whole(parseLine));

describe("exportMarkdown", () => {
  test("the whole conversation, oldest first, with long messages in full and no tool calls, results or thinking", async () => {
    const out = await exportMarkdown(reader, "Exporting", "em");
    expect(out.complete).toBe(true);
    expect(out.messages).toBe(300);
    expect(out.text.startsWith("# Exporting\n\nProject: em\n\n### You")).toBe(true);
    expect(out.text).toContain(LONG);
    expect(out.text.indexOf("question 0")).toBeLessThan(out.text.indexOf("answer 0"));
    expect(out.text.indexOf("answer 149")).toBeGreaterThan(out.text.indexOf("question 149"));
    expect(out.text).not.toMatch(/tool output|hidden plan|echo \d/);
    expect(out.text).toContain("### You · 2026-12-03 10:15 UTC");
  });

  test("a small budget keeps the newest messages and says older ones are left out", async () => {
    const out = await exportMarkdown(reader, "Exporting", "em", 2000);
    expect(out.complete).toBe(false);
    expect(out.text).toContain("Older messages are left out");
    expect(out.text).toContain("answer 149");
    expect(out.text).not.toContain("question 0\n");
    expect(out.messages).toBeGreaterThan(0);
    expect(out.messages).toBeLessThan(300);
  });

  test("the view still cuts long messages afterwards, and an error in a parse does not leave the cut off", async () => {
    expect(() => unclipped(() => { throw new Error("boom"); })).toThrow("boom");
    let cut: string | undefined;
    for (let c: number | null | undefined = undefined; c !== null && !cut; ) {
      const p = await readPage(file, c, 100);
      cut = p.entries.find((e) => e.id === "q3:0")?.text;
      c = p.cursor;
    }
    expect(cut!.length).toBe(4000);
  });
});

describe("the export route", () => {
  const get = (path: string, token: string | null, auth = true) =>
    handleSessions(new Request(`http://x${path}`, { headers: auth && token ? { authorization: `Bearer ${token}` } : {} }), new URL(`http://x${path}`), token);

  test("answers JSON for copying and a Markdown file for saving", async () => {
    const json = (await (await get(`/api/sessions/${ID}?export=md`, "t"))!.json()) as { ok: boolean; text: string; messages: number; complete: boolean };
    expect(json).toMatchObject({ ok: true, messages: 300, complete: true });
    expect(json.text).toContain(LONG);
    const file = (await get(`/api/sessions/${ID}?export=md&download=1`, "t"))!;
    expect(file.headers.get("content-type")).toContain("text/markdown");
    expect(file.headers.get("content-disposition")).toBe('attachment; filename="exporting.md"');
    expect(await file.text()).toBe(json.text);
  });

  test("needs a sign-in and a session that exists", async () => {
    expect((await get(`/api/sessions/${ID}?export=md`, null))?.status).toBe(403);
    expect((await get(`/api/sessions/${ID}?export=md`, "t", false))?.status).toBe(401);
    expect((await get(`/api/sessions/01a5aaaa-0000-7547-9f21-2257ddb40fae?export=md`, "t"))?.status).toBe(404);
  });
});
