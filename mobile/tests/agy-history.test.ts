import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mediaUrl } from "../agy-media.ts";
import { agyForward, agyPage, agySearch, firstTranscriptStep, HIST_BASE } from "../agy-history.ts";
import { agyLineParser } from "../agy-transcript.ts";

const ID = "bb00000b-0000-4000-8000-00000000000b";
const root = mkdtempSync(join(tmpdir(), "agy-hist-"));
const saved = process.env.AGY_DIR;
const brain = join(root, "brain", ID);
const media = join(brain, ".tempmediaStorage");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const copy = (n: number) => join(media, `media_${ID}_${1781863000000 + n}.png`);

// A minimal protobuf encoder: enough to lay a step out the way agy does.
const varint = (n: number): number[] => {
  const o: number[] = [];
  for (; n >= 0x80; n = Math.floor(n / 128)) o.push((n % 128) | 0x80);
  return [...o, n];
};
const bytes = (f: number, b: Uint8Array | number[]): number[] => [...varint(f * 8 + 2), ...varint(b.length), ...b];
const text = (f: number, s: string) => bytes(f, Buffer.from(s));
const num = (f: number, n: number) => [...varint(f * 8), ...varint(n)];
const msg = (f: number, ...parts: number[][]) => bytes(f, parts.flat());
const stamp = (sec: number) => new Uint8Array(msg(1, num(1, sec)));

const header = (name: string, args: object) => msg(5, msg(4, text(1, "id1"), text(2, name), text(3, JSON.stringify(args)), text(9, name)));
const user = (s: string) => [...num(1, 14), ...msg(19, text(2, s), text(3, `\n\`${s}`))];
const planner = (content: string, calls: [string, object][]) => [
  ...num(1, 15),
  ...msg(20, text(1, content), ...calls.map(([n, a]) => msg(7, text(1, "c"), text(2, n), text(3, JSON.stringify(a)), text(9, n))), text(8, content)),
];
const result = (type: number, field: number, name: string, args: object, ...inner: number[][]) => [...num(1, type), ...header(name, args), ...msg(field, ...inner)];

let lines: string[];

beforeAll(() => {
  process.env.AGY_DIR = root;
  mkdirSync(media, { recursive: true });
  mkdirSync(join(root, "conversations"), { recursive: true });
  mkdirSync(join(brain, ".system_generated", "logs"), { recursive: true });
  for (const n of [1, 2, 3, 4]) writeFileSync(copy(n), PNG);
  writeFileSync(join(brain, "kept.png"), PNG);
  lines = [
    `{"step_index":50,"type":"USER_INPUT","created_at":"2026-06-19T10:00:00Z","content":"<USER_REQUEST>\\nlater\\n</USER_REQUEST>"}`,
    `{"step_index":51,"type":"PLANNER_RESPONSE","created_at":"2026-06-19T10:00:01Z","content":"still here"}`,
  ];
  writeFileSync(join(brain, ".system_generated", "logs", "transcript.jsonl"), lines.join("\n") + "\n");
  const db = new Database(join(root, "conversations", `${ID}.db`));
  db.run("CREATE TABLE steps (idx integer PRIMARY KEY, step_type integer, metadata blob, step_payload blob)");
  const ins = db.prepare("INSERT INTO steps (idx, step_type, metadata, step_payload) VALUES (?, ?, ?, ?)");
  const add = (idx: number, type: number, payload: number[], sec = 1781863000 + idx) => ins.run(idx, type, stamp(sec), new Uint8Array(payload));
  add(0, 14, user("fix the login"));
  add(1, 98, [...num(1, 98), ...msg(111, text(1, "injected context"))]); // hidden, as in the log
  add(2, 15, planner("Looking.", [["run_command", { CommandLine: "git log", Cwd: "/x" }], ["view_file", { AbsolutePath: join(brain, "kept.png") }]]));
  add(3, 21, result(21, 28, "run_command", { CommandLine: "git log" }, text(2, "/x"), msg(21, text(1, "\x1b[33mcommit abc\x1b[m\r\nAuthor: me\r\nlong enough output to dominate the result")), text(23, "git log")));
  add(4, 8, result(8, 14, "view_file", { AbsolutePath: join(brain, "kept.png") }, text(1, "file:///x/kept.png"), text(4, ""), text(8, "image/png"), text(9, copy(1)))); // original can be served
  add(5, 8, result(8, 14, "view_file", { AbsolutePath: "/tmp/elsewhere.png" }, text(1, "file:///tmp/elsewhere.png"), text(4, "caption"), text(9, copy(2)))); // original cannot: the copy
  add(7, 23, [...num(1, 23), ...msg(30, text(4, "Browser task"), text(19, "open the page"), text(20, copy(1)), text(20, copy(3)), text(20, copy(4)))]); // lists a seen copy again
  add(9, 101, [...num(1, 101), ...msg(114, text(1, "system message"))]);
  add(60, 15, planner("after the log began", [])); // the log has it
  db.close();
});
afterAll(() => {
  if (saved === undefined) delete process.env.AGY_DIR;
  else process.env.AGY_DIR = saved;
  rmSync(root, { recursive: true, force: true });
});

const parse = () => agyLineParser(ID);
const slim = (e: { id: string; kind: string; tool?: string; text: string; images?: string[] }) => [e.id, e.kind, e.tool ?? "", e.text, e.images ?? []];

describe("agy history", () => {
  test("firstTranscriptStep reads the first step index", () => {
    expect(firstTranscriptStep(join(brain, ".system_generated", "logs", "transcript.jsonl"))).toBe(50);
  });

  test("older steps come back as the entries the log would give, ahead of it", async () => {
    const page = await agyPage(ID, undefined, 40, parse(), root);
    expect(page.cursor).toBeNull();
    expect(page.entries.map((e) => e.id)).toEqual(["0:0", "2:0", "2:1", "2:2", "3:0", "4:0", "5:0", "7:0", "50:0", "51:0"]);
    const byId = new Map(page.entries.map((e) => [e.id, e]));
    expect(slim(byId.get("0:0")!)).toEqual(["0:0", "user", "", "fix the login", []]);
    expect(slim(byId.get("2:0")!)).toEqual(["2:0", "assistant", "", "Looking.", []]);
    expect(byId.get("2:1")).toMatchObject({ kind: "tool", tool: "run_command", text: "run_command: git log" });
    // colour codes and CRLF are gone; the output, not the cwd or command line, is the result
    expect(byId.get("3:0")).toMatchObject({ kind: "result", tool: "run_command", text: "commit abc\nAuthor: me\nlong enough output to dominate the result" });
  });

  test("images: served original, else agy's copy, each file once", async () => {
    const byId = new Map((await agyPage(ID, undefined, 40, parse(), root)).entries.map((e) => [e.id, e]));
    expect(byId.get("4:0")?.images).toEqual([mediaUrl(ID, join(brain, "kept.png"))]);
    expect(byId.get("5:0")?.images).toEqual([mediaUrl(ID, copy(2))]);
    expect(byId.get("5:0")?.text).toBe("caption");
    expect(byId.get("4:0")?.text).toBe(join(brain, "kept.png")); // no content: the path, not "image/png"
    expect(byId.get("7:0")?.images).toEqual([mediaUrl(ID, copy(3)), mediaUrl(ID, copy(4))]);
  });

  test("hidden steps stay hidden", async () => {
    const texts = (await agyPage(ID, undefined, 40, parse(), root)).entries.map((e) => e.text).join("\n");
    expect(texts).not.toContain("injected context");
    expect(texts).not.toContain("system message");
    expect(texts).not.toContain("after the log began");
  });

  test("history pages back through a cursor above any file offset", async () => {
    const first = await agyPage(ID, undefined, 4, parse(), root);
    expect(first.entries.map((e) => e.id)).toEqual(["5:0", "7:0", "50:0", "51:0"]);
    expect(first.cursor).toBeGreaterThanOrEqual(HIST_BASE);
    const second = await agyPage(ID, first.cursor!, 4, parse(), root);
    expect(second.entries.map((e) => e.id)).toEqual(["2:1", "2:2", "3:0", "4:0"]);
    const third = await agyPage(ID, second.cursor!, 4, parse(), root);
    expect(third.entries.map((e) => e.id)).toEqual(["0:0", "2:0"]);
    expect(third.cursor).toBeNull();
  });

  test("search covers the log and then the database history, newest first, and each hit opens where it is", async () => {
    const hit = async (q: string) => (await agySearch(ID, q, undefined, parse(), root)).hits.map((h) => [h.id, h.at >= HIST_BASE ? "hist" : "log"]);
    expect(await hit("still here")).toEqual([["51:0", "log"]]);
    expect(await hit("login")).toEqual([["0:0", "hist"]]);
    expect(await hit("Looking")).toEqual([["2:0", "hist"]]);
    const [h] = (await agySearch(ID, "login", undefined, parse(), root)).hits;
    expect((await agyForward(ID, h!.at, 2, parse(), root)).entries[0]!.id).toBe("0:0");
    expect((await agySearch(ID, "injected context", undefined, parse(), root)).hits).toEqual([]); // hidden steps stay hidden
  });

  test("reading forward from the start gives the same messages as paging back, history first", async () => {
    const back: string[] = [];
    for (let page = await agyPage(ID, undefined, 4, parse(), root); ; page = await agyPage(ID, page.cursor!, 4, parse(), root)) {
      back.unshift(...page.entries.map((e) => e.id));
      if (page.cursor === null) break;
    }
    const fwd: string[] = [];
    let next: number | null = 0;
    while (next !== null) {
      const page: Awaited<ReturnType<typeof agyForward>> = await agyForward(ID, next, 3, parse(), root);
      fwd.push(...page.entries.map((e) => e.id));
      next = page.next;
    }
    expect(fwd).toEqual(back);
  });
});
