import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deleteMany, deleteNote, geminiNotes, handleGeminiNotes, markRead, markUnread, purgeTrash, undoDelete, UNDO_MS } from "../gemini-routes.ts";

const dir = mkdtempSync(join(tmpdir(), "gemini-notes-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const NOW = 1_700_000_000_000;
const put = (sub: string, at: number, pane: string | null, text: string) => {
  mkdirSync(join(dir, sub), { recursive: true });
  writeFileSync(join(dir, sub, `${at}-${pane ?? "none"}.json`), JSON.stringify({ at, pane, cwd: "/h/Develop/em-pi", text }));
};

describe("gemini notes", () => {
  test("lists unread and a week of read notes together, newest first, and skips a note still being written", () => {
    put("", NOW - 1000, "%1", "(automatic) omp finished");
    put("", NOW - 5000, null, "from em report");
    put("read", NOW - 3000, "%2", "earlier one");
    put("read", NOW - 8 * 24 * 3600 * 1000, "%2", "too old");
    writeFileSync(join(dir, ".half.json.part"), "{");
    writeFileSync(join(dir, `${NOW - 500}-x.json`), "{not json");
    const r = geminiNotes(dir, NOW);
    expect(r.unread).toBe(3);
    expect(r.notes.map((n) => [n.text, n.read, n.paneId, n.project])).toEqual([
      ["(unreadable note)", false, null, null],
      ["(automatic) omp finished", false, "%1", "em-pi"],
      ["earlier one", true, "%2", "em-pi"],
      ["from em report", false, null, "em-pi"],
    ]);
  });

  test("a read note says when it moved into read/, a waiting note says nothing", () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-readat-"));
    try {
      const old = Date.now() - 3 * 24 * 3600 * 1000;
      writeFileSync(join(d, `${old}-a.json`), JSON.stringify({ at: old, text: "old note" }));
      writeFileSync(join(d, `${old + 1}-b.json`), JSON.stringify({ at: old + 1, text: "still waiting" }));
      const before = Date.now() - 2000;
      expect(markRead(d, `${old}-a.json`)).toEqual({ ok: true }); // the move is what stamps it: a rename keeps the write time but not the change time
      const notes = geminiNotes(d).notes;
      const read = notes.find((n) => n.text === "old note")!;
      expect(read.at).toBe(old);
      expect(read.readAt!).toBeGreaterThanOrEqual(before);
      expect(read.readAt!).toBeLessThanOrEqual(Date.now() + 2000);
      expect(notes.find((n) => n.text === "still waiting")!.readAt).toBeNull();
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("a read note keeps its read time through delete and Undo, and gets a new one when read again", async () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-readat-undo-"));
    try {
      const old = Date.now() - 3 * 24 * 3600 * 1000;
      writeFileSync(join(d, `${old}-a.json`), JSON.stringify({ at: old, text: "n" }));
      writeFileSync(join(d, `${old + 1}-b.json`), JSON.stringify({ at: old + 1, text: "other" }));
      const readAt = (text: string) => geminiNotes(d).notes.find((n) => n.text === text)!.readAt!;
      markRead(d, `${old}-a.json`);
      markRead(d, `${old + 1}-b.json`);
      const first = readAt("n");
      const firstOther = readAt("other");
      await Bun.sleep(1100); // long enough that a fresh move would show a later change time
      const del = deleteMany(d, [`read/${old}-a.json`, `read/${old + 1}-b.json`]);
      expect(del.ok && del.removed).toBe(2);
      expect(undoDelete(d, del.ok ? del.undo : null)).toEqual({ ok: true, restored: 2 });
      expect(readAt("n")).toBe(first);
      expect(readAt("other")).toBe(firstOther);
      expect(markUnread(d, `read/${old}-a.json`)).toEqual({ ok: true });
      await Bun.sleep(1100);
      markRead(d, `${old}-a.json`);
      expect(readAt("n")).toBeGreaterThanOrEqual(first + 1000); // read again: a new time, not the saved one
      expect(readAt("other")).toBe(firstOther);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("marking a read note unread moves exactly that file back, and refuses anything else", async () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-unread-"));
    try {
      mkdirSync(join(d, "read"));
      writeFileSync(join(d, "read", "5-a.json"), "{}");
      writeFileSync(join(d, "read", "6-b.json"), "{}");
      writeFileSync(join(d, "7-c.json"), "{}");
      const post = (body: unknown, auth = "Bearer secret") => {
        const u = new URL("http://x/api/gemini-notes/unread");
        return handleGeminiNotes(new Request(u.href, { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) }), u, "secret", d);
      };
      expect((await post({ id: "read/5-a.json" }, "Bearer nope"))!.status).toBe(401);
      expect((await post({ id: "read/5-a.json" }))!.status).toBe(200);
      expect(existsSync(join(d, "5-a.json"))).toBe(true);
      expect(existsSync(join(d, "read", "5-a.json"))).toBe(false);
      expect(existsSync(join(d, "read", "6-b.json"))).toBe(true); // the other read note stays read
      expect((await post({ id: "read/5-a.json" }))!.status).toBe(404); // already moved
      for (const id of ["../etc/passwd", "read/../7-c.json", "read/sub/x.json", "7-c.json", "read/.hidden.json", "read/x.txt", 5]) {
        expect((await post({ id }))!.status).toBe(400);
      }
      expect(existsSync(join(d, "7-c.json"))).toBe(true);
      writeFileSync(join(d, "read", "7-c.json"), "{}");
      expect(markUnread(d, "read/7-c.json")).toMatchObject({ ok: false, status: 409 }); // never overwrites a waiting note
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("marking a waiting note read moves exactly that file into read/, and refuses anything else", async () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-read-"));
    try {
      writeFileSync(join(d, "5-a.json"), "{}");
      writeFileSync(join(d, "6-b.json"), "{}");
      mkdirSync(join(d, "read"));
      writeFileSync(join(d, "read", "7-c.json"), "{}");
      const post = (body: unknown, auth = "Bearer secret") => {
        const u = new URL("http://x/api/gemini-notes/read");
        return handleGeminiNotes(new Request(u.href, { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) }), u, "secret", d);
      };
      expect((await post({ id: "5-a.json" }, "Bearer nope"))!.status).toBe(401);
      expect((await post({ id: "5-a.json" }))!.status).toBe(200);
      expect(existsSync(join(d, "read", "5-a.json"))).toBe(true);
      expect(existsSync(join(d, "5-a.json"))).toBe(false);
      expect(existsSync(join(d, "6-b.json"))).toBe(true); // the other waiting note stays waiting
      expect((await post({ id: "5-a.json" }))!.status).toBe(404); // already moved
      for (const id of ["../etc/passwd", "read/7-c.json", "sub/x.json", ".hidden.json", "x.txt", 5]) {
        expect((await post({ id }))!.status).toBe(400);
      }
      writeFileSync(join(d, "7-c.json"), "{}");
      expect(markRead(d, "7-c.json")).toMatchObject({ ok: false, status: 409 }); // never overwrites a read note
      expect(existsSync(join(d, "7-c.json"))).toBe(true);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("deleting removes exactly the one note named, waiting or read, and nothing else", async () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-delete-"));
    try {
      mkdirSync(join(d, "read"));
      writeFileSync(join(d, "read", "5-a.json"), "{}");
      writeFileSync(join(d, "read", "6-b.json"), "{}");
      writeFileSync(join(d, "7-c.json"), "{}");
      const post = (body: unknown, auth = "Bearer secret") => {
        const u = new URL("http://x/api/gemini-notes/delete");
        return handleGeminiNotes(new Request(u.href, { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) }), u, "secret", d);
      };
      expect((await post({ id: "read/5-a.json" }, "Bearer nope"))!.status).toBe(401);
      expect(existsSync(join(d, "read", "5-a.json"))).toBe(true);
      expect((await post({ id: "read/5-a.json" }))!.status).toBe(200);
      expect(existsSync(join(d, "read", "5-a.json"))).toBe(false);
      expect(existsSync(join(d, "read", "6-b.json"))).toBe(true);
      expect((await post({ id: "read/5-a.json" }))!.status).toBe(404);
      writeFileSync(join(d, ".8-d.json"), "{}");
      for (const id of ["../7-c.json", "read/../7-c.json", "read/sub/x.json", "read/.hidden.json", ".8-d.json", "read/read/6-b.json", "sub/7-c.json", "7-c.txt", "read", 7]) {
        expect((await post({ id }))!.status).toBe(400);
      }
      expect(existsSync(join(d, "7-c.json"))).toBe(true);
      expect(existsSync(join(d, ".8-d.json"))).toBe(true); // still being written
      expect((await post({ id: "7-c.json" }))!.status).toBe(200);
      expect(existsSync(join(d, "7-c.json"))).toBe(false);
      expect(existsSync(join(d, "read", "6-b.json"))).toBe(true); // a waiting delete never reaches read/
      expect((await post({ id: "7-c.json" }))!.status).toBe(404);
      expect(deleteNote(d, "read/6-b.json")).toMatchObject({ ok: true });
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("a delete can be undone for a minute: the notes come back where they were, then the trash is swept", async () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-undo-"));
    try {
      mkdirSync(join(d, "read"));
      writeFileSync(join(d, "read", "5-a.json"), "{}");
      writeFileSync(join(d, "7-c.json"), "{}");
      writeFileSync(join(d, "8-d.json"), "{}");
      const post = async (path: string, body: unknown) => {
        const u = new URL(`http://x/api/gemini-notes/${path}`);
        return handleGeminiNotes(new Request(u.href, { method: "POST", headers: { authorization: "Bearer secret" }, body: JSON.stringify(body) }), u, "secret", d);
      };
      const del = await (await post("delete-many", { ids: ["read/5-a.json", "7-c.json"] }))!.json() as { removed: number; undo: string };
      expect(del.removed).toBe(2);
      expect(existsSync(join(d, "7-c.json"))).toBe(false);
      expect(geminiNotes(d, NOW).notes.map((n) => n.id)).toEqual(["8-d.json"]); // the trash is not listed
      expect((await post("undo", { undo: "../x" }))!.status).toBe(400);
      expect((await post("undo", {}))!.status).toBe(400);
      const back = await (await post("undo", { undo: del.undo }))!.json();
      expect(back).toEqual({ ok: true, restored: 2 });
      expect(existsSync(join(d, "read", "5-a.json"))).toBe(true); // a read note goes back to read/
      expect(existsSync(join(d, "7-c.json"))).toBe(true); // a waiting one back to waiting
      expect((await post("undo", { undo: del.undo }))!.status).toBe(404); // once only

      const one = await (await post("delete", { id: "8-d.json" }))!.json() as { undo: string };
      expect(typeof one.undo).toBe("string");
      writeFileSync(join(d, "8-d.json"), "{}"); // the name was taken meanwhile
      expect(undoDelete(d, one.undo)).toEqual({ ok: true, restored: 0 });

      const late = deleteNote(d, "7-c.json");
      expect(late.ok && existsSync(join(d, "7-c.json"))).toBe(false);
      purgeTrash(d, Date.now() + UNDO_MS - 1000);
      expect(undoDelete(d, late.ok ? late.undo : "")).toMatchObject({ ok: true }); // still inside the minute
      const gone = deleteNote(d, "7-c.json");
      purgeTrash(d, Date.now() + UNDO_MS + 5000);
      expect(undoDelete(d, gone.ok ? gone.undo : "")).toMatchObject({ ok: false, status: 404 });
      expect(existsSync(join(d, "7-c.json"))).toBe(false);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("deleting many removes the listed notes, waiting or read, skips gone ones, and one bad id refuses the batch", async () => {
    const d = mkdtempSync(join(tmpdir(), "gemini-many-"));
    try {
      mkdirSync(join(d, "read"));
      for (const f of ["1-a", "2-b", "3-c"]) writeFileSync(join(d, "read", `${f}.json`), "{}");
      writeFileSync(join(d, "9-w.json"), "{}");
      writeFileSync(join(d, "8-x.json"), "{}");
      writeFileSync(join(d, ".7-y.json"), "{}");
      const post = (body: unknown, auth = "Bearer secret") => {
        const u = new URL("http://x/api/gemini-notes/delete-many");
        return handleGeminiNotes(new Request(u.href, { method: "POST", headers: { authorization: auth }, body: JSON.stringify(body) }), u, "secret", d);
      };
      expect((await post({ ids: ["read/1-a.json"] }, "Bearer nope"))!.status).toBe(401);
      expect(existsSync(join(d, "read", "1-a.json"))).toBe(true);
      for (const ids of [["read/1-a.json", ".7-y.json"], ["read/1-a.json", "read/../9-w.json"], ["read/1-a.json", "sub/9-w.json"], ["read/1-a.json", 5], "read/1-a.json", undefined]) {
        expect((await post({ ids }))!.status).toBe(400);
      }
      expect(existsSync(join(d, "read", "1-a.json"))).toBe(true); // the batch with one bad id removed nothing
      expect(existsSync(join(d, "9-w.json"))).toBe(true);
      const ok = await post({ ids: ["read/1-a.json", "read/2-b.json", "read/2-b.json", "read/gone.json", "9-w.json"] });
      expect(await ok!.json()).toMatchObject({ ok: true, removed: 3 });
      expect(existsSync(join(d, "9-w.json"))).toBe(false);
      expect(existsSync(join(d, "read", "3-c.json"))).toBe(true); // not listed, so it stays
      expect(existsSync(join(d, "8-x.json"))).toBe(true);
      expect(existsSync(join(d, ".7-y.json"))).toBe(true); // still being written
      expect(deleteMany(d, [])).toEqual({ ok: true, removed: 0 });
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  test("an absent inbox is an empty list, and the route needs the token", async () => {
    expect(geminiNotes(join(dir, "nope"), NOW)).toEqual({ unread: 0, notes: [] });
    const url = new URL("http://x/api/gemini-notes");
    expect((await handleGeminiNotes(new Request(url.href), url, "secret", dir))!.status).toBe(401);
    const ok = await handleGeminiNotes(new Request(url.href, { headers: { authorization: "Bearer secret" } }), url, "secret", dir);
    expect(((await ok!.json()) as { unread: number }).unread).toBe(3); // the route reads the real clock, so only unread notes are certain to be in it
    const count = new URL("http://x/api/gemini-notes?count=1");
    const light = await handleGeminiNotes(new Request(count.href, { headers: { authorization: "Bearer secret" } }), count, "secret", dir);
    expect(await light!.json()).toEqual({ ok: true, unread: 3 }); // no notes array: the pane list only needs the number
    expect(await handleGeminiNotes(new Request("http://x/api/other"), new URL("http://x/api/other"), "secret", dir)).toBeNull();
  });
});
