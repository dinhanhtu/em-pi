import { Database } from "bun:sqlite";
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composerOf, ghostIn, latestOffer } from "../ghost.ts";

const RULE = "─".repeat(40);
const omp = (box: string[]) => ["reply text", "", RULE, ...box, RULE, "  high Sonnet 5.5  gl-cwd", "💬 gl-cwd http://127.0.0.1:1"].join("\n");
const claude = (box: string[]) => ["● Hi.", "✻ Baked for 2s", RULE, ...box, RULE, "  ⏵⏵ auto mode on (shift+tab to cycle)"].join("\n");
// Rows of the screens above: the composer starts at row 3.
const ROW = 3;

describe("composerOf", () => {
  test("the rows between the last two rules, with the row of the first", () => {
    expect(composerOf(omp([" next step"]))).toEqual({ row: ROW, lines: [" next step"] });
  });
  test("no box without two rules, or with a stretch too tall to be one", () => {
    expect(composerOf("a\nb")).toBeNull();
    expect(composerOf([RULE, ...Array(20).fill("x"), RULE].join("\n"))).toBeNull();
  });
});

describe("a suggestion in omp's box", () => {
  const stored = "Run exactly this bash command and nothing else: podman rm -f zzzz-none5";
  test("is the stored offer when the cursor is in front of the text and the shown text starts it", () => {
    const shown = " Run exactly this bash command and nothi";
    expect(ghostIn("omp", omp([shown]), { x: 1, y: ROW }, stored)).toBe(stored);
    expect(ghostIn("omp", omp([` ${stored}`]), { x: 1, y: ROW }, stored)).toBe(stored);
  });
  test("is not one when the cursor is after the text: that is a draft, even one equal to the offer", () => {
    expect(ghostIn("omp", omp([` ${stored}`]), { x: 1 + stored.length, y: ROW }, stored)).toBeNull();
    expect(ghostIn("omp", omp([" my draft text"]), { x: 14, y: ROW }, stored)).toBeNull();
  });
  test("is not one when what is shown is not the stored offer (a draft with the cursor moved to its start), or nothing was stored", () => {
    expect(ghostIn("omp", omp([" my draft text"]), { x: 1, y: ROW }, stored)).toBeNull();
    expect(ghostIn("omp", omp([` ${stored}`]), { x: 1, y: ROW }, null)).toBeNull();
  });
  test("is not one in an empty box, or when the cursor is on another row", () => {
    expect(ghostIn("omp", omp([""]), { x: 1, y: ROW }, stored)).toBeNull();
    expect(ghostIn("omp", omp([` ${stored}`]), { x: 1, y: 20 }, stored)).toBeNull();
  });
  test("a trailing ellipsis from truncation does not stop the match", () => {
    expect(ghostIn("omp", omp([" Run exactly this bash command…"]), { x: 1, y: ROW }, stored)).toBe(stored);
  });
});

describe("a suggestion in Claude Code's box", () => {
  test("is the text after the prompt, joined across wrapped rows, with the cursor in front of it", () => {
    expect(ghostIn("claude", claude(["❯ run the tests and fix", "  what fails"]), { x: 2, y: ROW }, null)).toBe("run the tests and fix what fails");
  });
  test("is not one when the cursor is after the text, or the box is empty", () => {
    expect(ghostIn("claude", claude(["❯ my draft"]), { x: 11, y: ROW }, null)).toBeNull();
    expect(ghostIn("claude", claude(["❯ "]), { x: 2, y: ROW }, null)).toBeNull();
  });
  test("the session list's fixed placeholder is not a suggestion", () => {
    const list = ["  Needs input", RULE, "❯ describe a task for a new session", RULE, "  enter to open · space to reply · ctrl+x to remove"].join("\n");
    expect(ghostIn("claude", list, { x: 2, y: 3 }, null)).toBeNull();
  });
});

describe("latestOffer", () => {
  const dirs: string[] = [];
  afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));
  const make = () => {
    const dir = mkdtempSync(join(tmpdir(), "empi-offers-"));
    dirs.push(dir);
    const file = join(dir, "history.db");
    const db = new Database(file);
    db.run("CREATE TABLE composer_prediction_offers (id INTEGER PRIMARY KEY AUTOINCREMENT, session_path TEXT NOT NULL, session_id TEXT NOT NULL, turn_id TEXT NOT NULL, text TEXT NOT NULL, UNIQUE (session_id, turn_id, text))");
    db.run("CREATE TABLE composer_prediction_accepts (offer_id INTEGER PRIMARY KEY REFERENCES composer_prediction_offers(id) ON DELETE CASCADE)");
    const offer = (path: string, turn: string, text: string) => db.run("INSERT INTO composer_prediction_offers (session_path, session_id, turn_id, text) VALUES (?, 's', ?, ?)", [path, turn, text]);
    return { file, db, offer };
  };
  test("is the newest offer of that session, and none once it was accepted", () => {
    const { file, db, offer } = make();
    offer("/a.jsonl", "t1", "first");
    offer("/b.jsonl", "t1", "other session");
    offer("/a.jsonl", "t2", "second");
    expect(latestOffer("/a.jsonl", file)).toBe("second");
    db.run("INSERT INTO composer_prediction_accepts (offer_id) VALUES (3)");
    expect(latestOffer("/a.jsonl", file)).toBeNull(); // the person took it: it is a message now, not a suggestion
    expect(latestOffer("/none.jsonl", file)).toBeNull();
    db.close();
  });
  test("a missing or older database is no suggestion, not an error", () => {
    expect(latestOffer("/a.jsonl", "/nonexistent/history.db")).toBeNull();
    const { file, db } = make();
    db.run("DROP TABLE composer_prediction_offers");
    db.close();
    expect(latestOffer("/a.jsonl", file)).toBeNull();
  });
});
