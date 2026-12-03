import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mediaUrl } from "../agy-media.ts";
import { tempMediaIndex } from "../agy-tempmedia.ts";
import { agyLineParser } from "../agy-transcript.ts";

const ID = "aa00000a-0000-4000-8000-00000000000a";
const root = mkdtempSync(join(tmpdir(), "agy-temp-"));
const saved = process.env.AGY_DIR;
const brain = join(root, "brain", ID);
const media = join(brain, ".tempmediaStorage");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

const T = (sec: number) => new Date(Date.UTC(2026, 5, 19, 10, 20, sec)).toISOString().replace(".000", "");
const step = (step_index: number, type: string, sec: number, extra: object = {}) => JSON.stringify({ step_index, type, created_at: T(sec), ...extra });
const copy = (sec: number, ms: number) => {
  const name = `media_${ID}_${Date.UTC(2026, 5, 19, 10, 20, sec) + ms}.png`;
  writeFileSync(join(media, name), PNG);
  return join(media, name);
};

let viewedCopy: string;
let shotCopy: string;
let dupCopy: string;
let strayCopy: string;
let lines: string[];

beforeAll(() => {
  process.env.AGY_DIR = root;
  mkdirSync(media, { recursive: true });
  mkdirSync(join(root, "brain", ID, "logs"), { recursive: true });
  mkdirSync(join(brain, ".system_generated", "logs"), { recursive: true });
  // 10..12: view of a file outside the allowed folders -> its copy belongs to the VIEW_FILE step.
  // 20..21: a browser action with no result step in the same second -> the copy belongs to the call.
  // 30..31: view of an image the transcript already previews -> its copy is not shown again.
  lines = [
    step(10, "PLANNER_RESPONSE", 10, { tool_calls: [{ name: "view_file", args: { AbsolutePath: JSON.stringify("/tmp/outside.png") } }] }),
    step(11, "VIEW_FILE", 11),
    step(20, "PLANNER_RESPONSE", 20, { content: "Taking a screenshot.", tool_calls: [{ name: "manage_task", args: { Instruction: '"shot"' } }] }),
    step(21, "GENERIC", 24, { content: "Created At: x\nCompleted At: x\ndone" }),
    step(30, "PLANNER_RESPONSE", 30, { tool_calls: [{ name: "view_file", args: { AbsolutePath: JSON.stringify(join(brain, "kept.png")) } }] }),
    step(31, "VIEW_FILE", 31),
  ];
  writeFileSync(join(brain, ".system_generated", "logs", "transcript.jsonl"), lines.join("\n") + "\n");
  viewedCopy = copy(11, 400);
  shotCopy = copy(20, 700);
  dupCopy = copy(31, 100);
  strayCopy = copy(50, 0); // no step near it
});
afterAll(() => {
  if (saved === undefined) delete process.env.AGY_DIR;
  else process.env.AGY_DIR = saved;
  rmSync(root, { recursive: true, force: true });
});

describe("agy tempmedia screenshots", () => {
  test("each copy lands on one step: the viewed file, or the call that took it; never both, never a stray", () => {
    const index = tempMediaIndex(ID, root, 1);
    expect([...index.entries()]).toEqual([[11, [viewedCopy]], [20, [shotCopy]]]);
    expect([...index.values()].flat()).not.toContain(dupCopy);
    expect([...index.values()].flat()).not.toContain(strayCopy);
  });

  test("the transcript shows them: a viewed image as a result, a screenshot under the call's first line", () => {
    const parse = agyLineParser(ID);
    expect(parse(lines[1]!)).toMatchObject([{ kind: "result", text: "viewed image", images: [mediaUrl(ID, viewedCopy)] }]);
    const call = parse(lines[2]!);
    expect(call.map((e) => [e.kind, e.images])).toEqual([["assistant", undefined], ["tool", [mediaUrl(ID, shotCopy)]]]);
    expect(parse(lines[5]!)).toEqual([]);
  });
});
