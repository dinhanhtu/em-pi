import { describe, expect, test } from "bun:test";
import { renderClaudeEntry } from "../claude-transcript.ts";
import { MAX_DIFF_CHARS, toolDiff } from "../tool-diff.ts";
import { renderEntry } from "../transcript.ts";

describe("toolDiff", () => {
  test("omp edit: files and operations, with the new lines marked added", () => {
    const input = "\n[src/a.ts#0693]\nPUT >93:\n+function f() {\n+  return 1;\n+}\nCUT 5.=7\n[src/b.ts#79C5]\nPUT 13.=19:\n+  x: 1,\n";
    const r = toolDiff("edit", { i: "why", input })!;
    expect(r.summary).toBe("edit: src/a.ts, src/b.ts");
    expect(r.diff.split("\n")).toEqual(["@ src/a.ts", "@@ PUT >93", "+function f() {", "+  return 1;", "+}", "@@ CUT 5.=7", "@ src/b.ts", "@@ PUT 13.=19", "+  x: 1,"]);
  });

  test("a body line that begins with - or + text keeps its own sign after the marker", () => {
    const r = toolDiff("edit", { input: "[a.md#1111]\nPUT 1:\n+- item\n++ item\n" })!;
    expect(r.diff.split("\n").slice(2)).toEqual(["+- item", "++ item"]);
  });

  test("write shows the whole file as added; Claude Edit shows old as removed and new as added", () => {
    expect(toolDiff("write", { path: "x.rs", content: "a\nb\n" })).toEqual({ summary: "write: x.rs", diff: "@ x.rs (2 lines)\n+a\n+b" });
    expect(toolDiff("Edit", { file_path: "y.ts", old_string: "a\nb", new_string: "c" })!.diff).toBe("@ y.ts\n-a\n-b\n+c");
    expect(toolDiff("MultiEdit", { file_path: "y.ts", edits: [{ old_string: "a", new_string: "b" }, { old_string: "c", new_string: "d" }] })!.diff).toBe("@ y.ts\n-a\n+b\n@ y.ts\n-c\n+d");
  });

  test("other tools and arguments it cannot read give nothing", () => {
    expect(toolDiff("bash", { command: "ls" })).toBeNull();
    expect(toolDiff("edit", { i: "x" })).toBeNull();
    expect(toolDiff("edit", { input: "no file header" })).toBeNull();
    expect(toolDiff("write", { path: "x" })).toBeNull();
  });

  test("a long diff is cut on a line boundary and says how much is left", () => {
    const r = toolDiff("write", { path: "big", content: Array.from({ length: 400 }, (_, i) => `line ${i}`.padEnd(40, "x")).join("\n") })!;
    expect(r.diff.length).toBeLessThan(MAX_DIFF_CHARS + 60);
    const last = r.diff.split("\n").at(-1)!;
    expect(last).toMatch(/^@ … \d+ more lines$/);
    expect(r.diff.split("\n").length - 1 + Number(/\d+/.exec(last)![0])).toBe(401); // shown lines + the rest = header + 400
  });
});

describe("in the transcripts", () => {
  test("omp: an edit call becomes a short tool line carrying its diff", () => {
    const line = { type: "message", id: "m1", timestamp: "t", message: { role: "assistant", content: [{ type: "toolCall", id: "c", name: "edit", arguments: { input: "[a.ts#0000]\nPUT 1:\n+x\n" } }] } };
    const [e] = renderEntry(line);
    expect(e).toMatchObject({ kind: "tool", tool: "edit", text: "edit: a.ts", diff: "@ a.ts\n@@ PUT 1\n+x" });
  });

  test("Claude Code: Edit carries its diff; Bash does not", () => {
    const line = { type: "assistant", uuid: "u", timestamp: "t", message: { content: [{ type: "tool_use", name: "Edit", input: { file_path: "a", old_string: "1", new_string: "2" } }, { type: "tool_use", name: "Bash", input: { command: "ls" } }] } };
    const [edit, bash] = renderClaudeEntry(line);
    expect(edit?.diff).toBe("@ a\n-1\n+2");
    expect(bash?.diff).toBeUndefined();
  });
});
