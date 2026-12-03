import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mediaUrl } from "../agy-media.ts";
import { agyHistory, firstTranscriptStep } from "../agy-history.ts";

const ID = "bb00000b-0000-4000-8000-00000000000b";
const root = mkdtempSync(join(tmpdir(), "agy-hist-"));
const saved = process.env.AGY_DIR;
const brain = join(root, "brain", ID);
const media = join(brain, ".tempmediaStorage");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const copy = (n: number) => join(media, `media_${ID}_${1781863000000 + n}.png`);

// Protobuf-ish: binary noise around the strings, as in a real step_payload.
const payload = (...strings: string[]) => Buffer.from(strings.map((s) => `\x08\x01\x12${String.fromCharCode(s.length & 0x7f)}${s}\x1a`).join(""));
const view = (path: string) => `{"AbsolutePath":${JSON.stringify(path)},"toolAction":"x"}`;

beforeAll(() => {
  process.env.AGY_DIR = root;
  mkdirSync(media, { recursive: true });
  mkdirSync(join(root, "conversations"), { recursive: true });
  mkdirSync(join(brain, ".system_generated", "logs"), { recursive: true });
  for (const n of [1, 2, 3, 4, 5]) writeFileSync(copy(n), PNG);
  writeFileSync(join(brain, "kept.png"), PNG);
  writeFileSync(join(brain, ".system_generated", "logs", "transcript.jsonl"), `{"step_index":50,"type":"GENERIC","created_at":"2026-06-19T10:00:00Z","content":"x"}\n{"step_index":51,"type":"GENERIC","created_at":"2026-06-19T10:00:01Z","content":"y"}\n`);
  const db = new Database(join(root, "conversations", `${ID}.db`));
  db.run("CREATE TABLE steps (idx integer PRIMARY KEY, step_type integer, metadata blob, step_payload blob)");
  const ins = db.prepare("INSERT INTO steps (idx, step_type, step_payload) VALUES (?, ?, ?)");
  ins.run(3, 8, payload(view(join(brain, "kept.png")), copy(1))); // original can be served: show it
  ins.run(5, 8, payload(view("/tmp/elsewhere.png"), copy(2))); // original cannot: show the copy
  ins.run(7, 23, payload(copy(1), copy(3), copy(4))); // subagent lists a seen copy again
  ins.run(9, 8, payload(view(join(brain, "nothing.png")))); // no copy recorded: nothing to show
  ins.run(11, 23, payload(copy(5).replace(".png", ".bmp"))); // not an image type
  ins.run(60, 23, payload(copy(5))); // after the transcript's first step: the log has it
  db.close();
});
afterAll(() => {
  if (saved === undefined) delete process.env.AGY_DIR;
  else process.env.AGY_DIR = saved;
  rmSync(root, { recursive: true, force: true });
});

describe("agy history images", () => {
  test("firstTranscriptStep reads the first step index", () => {
    expect(firstTranscriptStep(join(brain, ".system_generated", "logs", "transcript.jsonl"))).toBe(50);
  });

  test("recovers each older image once, from the step that first named it", () => {
    const e = agyHistory(ID, root);
    expect(e.map((x) => [x.id, x.kind, x.images])).toEqual([
      ["3:0", "tool", [mediaUrl(ID, join(brain, "kept.png"))]],
      ["5:0", "tool", [mediaUrl(ID, copy(2))]],
      ["7:0", "result", [mediaUrl(ID, copy(3)), mediaUrl(ID, copy(4))]],
    ]);
    expect(e[0]!.text).toContain("kept.png");
  });
});
