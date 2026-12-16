import { describe, expect, test } from "bun:test";
import { inline, markdownLines } from "../tui/markdown.ts";
import { transcriptLines } from "../tui/views.ts";
import { visible } from "../tui/term.ts";

const plain = (lines: string[]) => lines.map((l) => l.replace(/\x1b\[[0-9;]*m/g, ""));

describe("markdown in the text client", () => {
  test("inline marks become styles and their characters disappear; unmatched ones stay as written", () => {
    expect(inline("a **b** `c` *d* [e](http://x)")).toEqual([
      { text: "a ", style: "" }, { text: "b", style: "bold" }, { text: " ", style: "" }, { text: "c", style: "code" }, { text: " ", style: "" }, { text: "d", style: "italic" }, { text: " ", style: "" },
      { text: "e", style: "link" }, { text: " (http://x)", style: "dim" },
    ]);
    expect(plain(markdownLines("2 * 3 * 4 and snake_case_name and a lone ** here", 80))).toEqual(["2 * 3 * 4 and snake_case_name and a lone ** here"]);
  });

  test("lists keep a hanging indent when they wrap, headings lose their hashes, fences keep their text as written", () => {
    const lines = plain(markdownLines("## Checks\n- one two three four five six seven eight nine ten\n  - nested\n1. first\n\n```ts\nconst  a = 1;\n```", 24));
    expect(lines).toEqual(["Checks", "• one two three four", "  five six seven eight", "  nine ten", "  • nested", "1. first", "", "  ts", "  const  a = 1;"]);
  });

  test("a table becomes aligned columns under a rule, and quotes get a bar", () => {
    expect(plain(markdownLines("| name | n |\n|---|---|\n| alpha | 1 |\n| b | 22 |\n\n> said so", 40))).toEqual(["name  │ n", "──────┼───", "alpha │ 1", "b     │ 22", "", "▎ said so"]);
  });

  test("no line is wider than asked, a word longer than the width is cut, and each line closes its own colours", () => {
    const lines = markdownLines(`**${"word ".repeat(30)}** ${"x".repeat(100)} \`${"code ".repeat(20)}\``, 30);
    for (const l of lines) {
      expect(visible(l)).toBeLessThanOrEqual(30);
      const opens = (l.match(/\x1b\[(1|3|36|4)m/g) ?? []).length;
      const closes = (l.match(/\x1b\[(22|23|39|24)m/g) ?? []).length;
      expect(opens).toBe(closes);
    }
  });

  test("a session's agent and user messages are rendered, tool lines are not", () => {
    const lines = plain(transcriptLines([{ kind: "assistant", text: "**Pushed**\n- `abc`" }, { kind: "tool", tool: "bash", text: "ls **x**" }] as never, 60));
    expect(lines).toContain("  Pushed");
    expect(lines).toContain("  • abc");
    expect(lines).toContain("  ls **x**");
  });

  test("a callout is a coloured bar with its title and a body that is itself markdown; an unclosed one stays text", () => {
    const lines = markdownLines(":::warning Postgres is down\nit **failed**\n- one\n:::\nafter", 40);
    expect(plain(lines)).toEqual(["▎ Postgres is down", "▎ it failed", "▎ • one", "after"]);
    expect(lines[0]).toContain("\x1b[1;33m");
    expect(lines[1]!.startsWith("\x1b[33m▎")).toBe(true);
    expect(plain(markdownLines(":::note\nstreaming", 40))).toEqual([":::note", "streaming"]);
    expect(plain(markdownLines("::::note Outer\n:::tip\ninner\n:::\n::::", 40))).toEqual(["▎ Outer", "▎ ▎ Tip", "▎ ▎ inner"]);
  });

  test("coloured words become SGR colours; other TeX and money stay as typed", () => {
    const [line] = markdownLines("a $\\textcolor{red}{two words}$ b $\\colorbox{#ff0000}{x}$", 60);
    expect(line).toContain("\x1b[31mtwo\x1b[39;49m");
    expect(line).toContain("\x1b[48;2;255;0;0mx\x1b[39;49m");
    expect(plain([line!])[0]).toBe("a two words b x");
    expect(plain(markdownLines("pay $5 and $6, then $x^2$", 60))).toEqual(["pay $5 and $6, then $x^2$"]);
    expect(plain(markdownLines("$\\textcolor{notacolor}{hi}$", 60))).toEqual(["$\\textcolor{notacolor}{hi}$"]);
  });
});
