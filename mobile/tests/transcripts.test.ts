import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleSessions } from "../session-routes.ts";
import { findSessionFile, listSessions } from "../sessions.ts";
import { readPage, renderEntry } from "../transcript.ts";
import { readForward } from "../transcript-forward.ts";

const ID_A = "01a142d2-b309-7547-9f21-2257ddb40fae";
const ID_B = "01a22fa7-9602-73c0-b6f1-6758187ccef6";
const root = mkdtempSync(join(tmpdir(), "em-pi-sessions-"));

const header = (id: string, cwd: string, title: string) => JSON.stringify({ type: "session", id, cwd, title });
const msg = (id: string, role: string, content: unknown, extra: object = {}) =>
  JSON.stringify({ type: "message", id, timestamp: "2026-12-03T00:00:00Z", message: { role, content, ...extra } });
const text = (t: string) => [{ type: "text", text: t }];

// 300 user/assistant pairs of ~8 KB (about 5 MB), plus noise lines and one 3 MB tool result.
function bigSession(): { lines: string[]; ids: string[] } {
  // Real files start with a rewritable `title` record, then the `session` header.
  const lines = [JSON.stringify({ type: "title", title: "Big one" }), header(ID_A, "/home/u/Develop/em", "Stale title")];
  const ids: string[] = [];
  for (let i = 0; i < 300; i++) {
    lines.push(JSON.stringify({ type: "model_usage", id: `u${i}`, tokens: 1 }));
    lines.push(msg(`q${i}`, "user", text(`question ${i} ` + "x".repeat(3000))));
    ids.push(`q${i}:0`);
    if (i === 150) {
      lines.push(msg("big", "toolResult", text("R".repeat(3 * 1024 * 1024)), { toolName: "bash" }));
      ids.push("big:0");
    }
    lines.push(msg(`a${i}`, "assistant", [{ type: "thinking", thinking: "hmm" }, ...text(`answer ${i}`), { type: "toolCall", name: "bash", arguments: { command: `echo ${i}` } }]));
    ids.push(`a${i}:1`, `a${i}:2`);
  }
  return { lines, ids };
}

let fileA = "";
let expected: string[] = [];
beforeAll(() => {
  const dirA = join(root, "-Develop-em");
  const dirB = join(root, "-Develop-koufu-v1");
  mkdirSync(dirA);
  mkdirSync(dirB);
  const { lines, ids } = bigSession();
  expected = ids;
  lines.splice(6, 0, "{this is not json");
  fileA = join(dirA, `2026-10-16T03-47-47-081Z_${ID_A}.jsonl`);
  writeFileSync(fileA, lines.join("\n") + "\n");
  const fileB = join(dirB, `2026-12-01T03-30-41-794Z_${ID_B}.jsonl`);
  writeFileSync(fileB, header(ID_B, "/home/u/Develop/koufu-v1", "\u{F07E5} Newer") + "\n" + msg("m", "user", "plain string content") + "\n");
  utimesSync(fileA, 1_000_000, 1_000_000);
  process.env.OMP_SESSIONS_DIR = root;
});
afterAll(() => {
  delete process.env.OMP_SESSIONS_DIR;
});

describe("renderEntry", () => {
  test("drops thinking, summarises tool calls, keeps text", () => {
    const out = renderEntry(JSON.parse(msg("a", "assistant", [{ type: "thinking", thinking: "x" }, ...text("hi"), { type: "toolCall", name: "read", arguments: { path: "/a/b.ts" } }])));
    expect(out.map((e) => [e.kind, e.text])).toEqual([["assistant", "hi"], ["tool", "read: /a/b.ts"]]);
  });
  test("long text is cut and flagged; string content works; tool errors are marked", () => {
    const [long] = renderEntry(JSON.parse(msg("u", "user", "y".repeat(5000))));
    expect(long!.text.length).toBe(4000);
    expect(long!.truncated).toBe(true);
    expect(renderEntry(JSON.parse(msg("u", "user", "plain")))[0]!.text).toBe("plain");
    const [err] = renderEntry(JSON.parse(msg("r", "toolResult", text("boom"), { toolName: "bash", isError: true })));
    expect(err).toMatchObject({ kind: "result", tool: "bash", text: "error: boom" });
  });
  test("unrelated entry types render nothing", () => {
    expect(renderEntry({ type: "model_usage", id: "x" })).toEqual([]);
    expect(renderEntry(JSON.parse(msg("d", "developer", text("sys"))))).toEqual([]);
  });
});

describe("readForward", () => {
  test("pages from the first message to the end of a multi-MB file with no gaps or duplicates", async () => {
    const seen: string[] = [];
    let next: number | null = 0;
    let pages = 0;
    while (next !== null) {
      const page: Awaited<ReturnType<typeof readForward>> = await readForward(fileA, next, 25);
      seen.push(...page.entries.map((e) => e.id));
      next = page.next;
      pages++;
    }
    expect(seen).toEqual(expected);
    expect(pages).toBeGreaterThan(10);
  });

  test("the first page is the oldest entries, in chronological order", async () => {
    const page = await readForward(fileA, 0, 5);
    // A page ends on a whole line, and one assistant line is two entries.
    expect(page.entries.map((e) => e.id)).toEqual(expected.slice(0, page.entries.length));
    expect(page.entries.length).toBeGreaterThanOrEqual(5);
    expect(page.next).not.toBeNull();
  });
});

describe("entry positions", () => {
  test("an entry's `at`, from a backward or a forward page, opens the session at that entry", async () => {
    const back = (await readPage(fileA, undefined, 6)).entries;
    const fwd = (await readForward(fileA, 0, 6)).entries;
    for (const e of [...back, ...fwd]) {
      expect(e.at).toBeGreaterThan(0);
      expect((await readForward(fileA, e.at, 1)).entries[0]!.id.split(":")[0]).toBe(e.id.split(":")[0]!);
    }
  });
});

describe("readPage", () => {
  test("pages back through a multi-MB file with no gaps or duplicates", async () => {
    const seen: string[] = [];
    let cursor: number | undefined;
    let pages = 0;
    for (;;) {
      const page = await readPage(fileA, cursor, 25);
      seen.unshift(...page.entries.map((e) => e.id));
      pages++;
      if (page.cursor === null) break;
      cursor = page.cursor;
    }
    expect(seen).toEqual(expected);
    expect(pages).toBeGreaterThan(10);
  });

  test("first page is the newest entries, in chronological order", async () => {
    const page = await readPage(fileA, undefined, 5);
    expect(page.entries.map((e) => e.id)).toEqual(expected.slice(-5));
    expect(page.cursor).not.toBeNull();
  });

  test("a 3 MB tool result is truncated, not returned whole", async () => {
    let cursor: number | undefined;
    for (let i = 0; i < 200; i++) {
      const page = await readPage(fileA, cursor, 100);
      const big = page.entries.find((e) => e.id === "big:0");
      if (big) {
        expect(big.text.length).toBe(600);
        expect(big.truncated).toBe(true);
        return;
      }
      if (page.cursor === null) break;
      cursor = page.cursor;
    }
    throw new Error("large entry never found");
  });

  test("a cursor past the end is clamped", async () => {
    const page = await readPage(fileA, 10 ** 12, 3);
    expect(page.entries).toHaveLength(3);
  });
});

describe("session list and routes", () => {
  const req = (path: string, headers: Record<string, string> = {}) => new Request(`http://x${path}`, { headers });
  const get = (path: string, token: string | null, auth = true) =>
    handleSessions(req(path, auth && token ? { authorization: `Bearer ${token}` } : {}), new URL(`http://x${path}`), token);

  test("lists newest file first with header fields", async () => {
    const list = await listSessions(10);
    expect(list.map((s) => [s.id, s.project, s.title])).toEqual([
      [ID_B, "koufu-v1", "Newer"],
      [ID_A, "em", "Big one"],
    ]);
  });

  test("after=0 answers the start of a session, with the cursor to the rest and nothing older", async () => {
    const body = (await (await get(`/api/sessions/${ID_A}?after=0&limit=5`, "t"))!.json()) as { entries: { id: string }[]; cursor: number | null; next: number | null };
    expect(body.entries.map((e) => e.id)).toEqual(expected.slice(0, body.entries.length));
    expect(body.cursor).toBeNull();
    expect(body.next).not.toBeNull();
  });

  test("?q= searches the whole session; a query that is too short or too long is refused", async () => {
    const body = (await (await get(`/api/sessions/${ID_A}?q=question%20150`, "t"))!.json()) as { hits: { id: string }[]; cursor: number | null; size: number };
    expect(body.hits.map((h) => h.id)).toEqual(["q150:0"]);
    expect(body.size).toBeGreaterThan(0);
    expect((await get(`/api/sessions/${ID_A}?q=x`, "t"))?.status).toBe(400);
    expect((await get(`/api/sessions/${ID_A}?q=${"x".repeat(201)}`, "t"))?.status).toBe(400);
    expect((await get(`/api/sessions/${ID_A}?q=question`, null))?.status).toBe(403);
  });

  test("only real UUIDs resolve to a file", () => {
    expect(findSessionFile(ID_A)).toBe(fileA);
    expect(findSessionFile("../../etc/passwd")).toBeNull();
    expect(findSessionFile(ID_A.replace(/.$/, "0"))).toBeNull();
  });

  test("every session route is refused without a configured token", async () => {
    expect((await get("/api/sessions", null))?.status).toBe(403);
    expect((await get(`/api/sessions/${ID_A}`, null))?.status).toBe(403);
    expect((await get("/api/panes/%251/session", null))?.status).toBe(403);
    expect((await get("/api/sessions", "t", false))?.status).toBe(401);
  });

  test("transcript route pages with the cursor and rejects bad ids", async () => {
    type Page = { ok: boolean; project: string; entries: { id: string }[]; cursor: number | null };
    const first = (await (await get(`/api/sessions/${ID_A}?limit=5`, "t"))!.json()) as Page;
    expect(first.ok).toBe(true);
    expect(first.project).toBe("em");
    expect(first.entries).toHaveLength(5);
    const second = (await (await get(`/api/sessions/${ID_A}?limit=5&before=${first.cursor}`, "t"))!.json()) as Page;
    // Pages end on a line boundary, so a page can hold more than `limit` entries.
    const n = second.entries.length;
    expect(n).toBeGreaterThanOrEqual(5);
    expect(second.entries.map((e) => e.id)).toEqual(expected.slice(-5 - n, -5));
    expect((await get("/api/sessions/not-a-uuid", "t"))?.status).toBe(404);
  });

  test("non-session paths fall through", async () => {
    expect(await get("/api/nothing-here", "t")).toBeNull();
  });
});

describe("pasted images", () => {
  const HASH = "a".repeat(64);
  const image = (data: string) => ({ type: "image", data, mimeType: "image/webp" });

  test("omp blob references become image hashes; inline images keep a text placeholder", () => {
    const user = (content: unknown[]) => renderEntry({ type: "message", id: "u", timestamp: "t", message: { role: "user", content } });
    expect(user([{ type: "text", text: "see" }, image(`blob:sha256:${HASH}`)])).toMatchObject([{ kind: "user", text: "see", images: [`/api/blobs/${HASH}`] }]);
    expect(user([image(`blob:sha256:${HASH}`)])).toMatchObject([{ kind: "user", text: "", images: [`/api/blobs/${HASH}`] }]);
    expect(user([image("data:image/png;base64,AAAA")])).toMatchObject([{ kind: "user", text: "[image]" }]);
    expect(user([image("blob:sha256:../../etc/passwd")])[0]!.images).toBeUndefined();
  });

  test("a tool result keeps the images it returned", () => {
    const r = renderEntry({ type: "message", id: "r", timestamp: "t", message: { role: "toolResult", toolName: "browser", content: [{ type: "text", text: "shot" }, image(`blob:sha256:${HASH}`)] } });
    expect(r[0]).toMatchObject({ kind: "result", images: [`/api/blobs/${HASH}`] });
  });
});
