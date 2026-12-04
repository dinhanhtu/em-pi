import { describe, expect, test } from "bun:test";
import { renderClaudeEntry } from "../claude-transcript.ts";
import { MAX_DIFF_CHARS, editResultDiff, toolDiff } from "../tool-diff.ts";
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

describe("editResultDiff", () => {
  const diff = " 16|\n 17|#[pymodule]\n-18|fn old() {\n+18|fn new() {\n+19|    more();\n 20|    Ok(())\n\n 40|x\n-41|gone\n 42|y";

  test("keeps only the changed rows, one header per run, the signs and text exact", () => {
    const r = editResultDiff({ path: "/p/lib.rs", diff })!;
    expect(r.diff.split("\n")).toEqual(["@ /p/lib.rs", "@@ line 18", "-fn old() {", "+fn new() {", "+    more();", "@@ line 41", "-gone"]);
    expect(r.summary).toBe("edit applied: /p/lib.rs (+2 −2)");
  });

  test("a row whose text starts with | or a sign is kept whole; unnumbered rows are ignored", () => {
    const r = editResultDiff({ path: "a", diff: "-1|- item\n+1||x|\n…\nnot a row" })!;
    expect(r.diff.split("\n")).toEqual(["@ a", "@@ line 1", "-- item", "+|x|"]);
  });

  test("several files come from perFileResults, each under its own path", () => {
    const r = editResultDiff({ diff: "ignored", perFileResults: [{ path: "a", diff: "+1|x" }, { path: "b", diff: " 1|ctx" }, { path: "c", diff: "-2|y" }] })!;
    expect(r.diff.split("\n")).toEqual(["@ a", "@@ line 1", "+x", "@ c", "@@ line 2", "-y"]);
    expect(r.summary).toBe("edit applied: a, b, c (+1 −1)");
  });

  test("a result with nothing changed or no details gives nothing", () => {
    expect(editResultDiff({ path: "a", diff: " 1|ctx" })).toBeNull();
    expect(editResultDiff(undefined)).toBeNull();
    expect(editResultDiff({ errorKind: "x" })).toBeNull();
  });
});

describe("in the transcripts", () => {
  test("omp: an edit result shows what really changed, not the dump of the file region; an error keeps its text", () => {
    const res = (extra: object) => ({ type: "message", id: "r1", timestamp: "t", message: { role: "toolResult", toolName: "edit", content: [{ type: "text", text: "[a.ts#1]\n1:x" }], ...extra } });
    expect(renderEntry(res({ details: { path: "a.ts", diff: "-1|x\n+1|y" } }))[0]).toMatchObject({ kind: "result", tool: "edit", text: "edit applied: a.ts (+1 −1)", diff: "@ a.ts\n@@ line 1\n-x\n+y" });
    expect(renderEntry(res({ isError: true, details: { path: "a.ts", diff: "-1|x" } }))[0]).toMatchObject({ text: "error: [a.ts#1]\n1:x" });
    expect(renderEntry(res({ details: { errorKind: "stale" } }))[0]?.diff).toBeUndefined();
  });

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
