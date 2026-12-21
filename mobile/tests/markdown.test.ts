import { describe, expect, test } from "bun:test";
import { SINGLE_MATH, anchorOf, cells, outline, parseBlocks, resolveDocLink, singleMath, splitCallouts, splitUrls, tintOf } from "../web/src/markdown.ts";

describe("markdown blocks", () => {
  test("a table with no blank line before it, as an agent writes it", () => {
    const b = parseBlocks("Blocked:\n| Ticket | Status |\n|---|---|\n| PKF-376 | To Do |\n| PKF-132 | Reopened |\n\nafter");
    expect(b.map((x) => x.kind)).toEqual(["para", "table", "para"]);
    expect(b[1]).toEqual({ kind: "table", head: ["Ticket", "Status"], align: [null, null], rows: [["PKF-376", "To Do"], ["PKF-132", "Reopened"]] });
  });

  test("alignment, optional outer pipes and an escaped pipe inside a cell", () => {
    const [t] = parseBlocks("a | b | c\n:--|:-:|--:\nx \\| y | 2 | 3");
    expect(t).toEqual({ kind: "table", head: ["a", "b", "c"], align: ["left", "center", "right"], rows: [["x | y", "2", "3"]] });
    expect(cells("| a | b |")).toEqual(["a", "b"]);
  });

  test("a line with a pipe but no divider under it is prose, not a table", () => {
    expect(parseBlocks("use a | b to pipe\nnext").map((x) => x.kind)).toEqual(["para"]);
  });

  test("headings, rules, quotes and lists", () => {
    const b = parseBlocks("## Plan\n---\n> careful\n> now\n- one\n  - nested\n2. two\n\ntext");
    expect(b[0]).toEqual({ kind: "heading", level: 2, text: "Plan" });
    expect(b[1]).toEqual({ kind: "rule" });
    expect(b[2]).toEqual({ kind: "quote", text: "careful\nnow" });
    expect(b[3]).toEqual({ kind: "list", items: [{ depth: 0, marker: "•", text: "one" }, { depth: 1, marker: "•", text: "nested" }, { depth: 0, marker: "2.", text: "two" }] });
    expect(b[4]).toEqual({ kind: "para", text: "text" });
  });

  test("a list item wraps onto an indented line, and a hash without a space is not a heading", () => {
    const b = parseBlocks("- first line\n  more of it\n#nospace");
    expect(b[0]).toEqual({ kind: "list", items: [{ depth: 0, marker: "•", text: "first line\nmore of it" }] });
    expect(b[1]).toEqual({ kind: "para", text: "#nospace" });
  });

  test("a bold line of dashes is not a rule, and three stars are", () => {
    expect(parseBlocks("**done**").map((x) => x.kind)).toEqual(["para"]);
    expect(parseBlocks("***").map((x) => x.kind)).toEqual(["rule"]);
  });

  test("display math blocks: single-line, multi-line, and unclosed/inline edge cases", () => {
    const b = parseBlocks("Before:\n$$\n\\sum_{i=1}^n i\n$$\n$$E = mc^2$$\nAfter");
    expect(b).toEqual([
      { kind: "para", text: "Before:" },
      { kind: "math", text: "\\sum_{i=1}^n i" },
      { kind: "math", text: "E = mc^2" },
      { kind: "para", text: "After" },
    ]);
    expect(parseBlocks("$$a$$ + $$b$$")).toEqual([{ kind: "para", text: "$$a$$ + $$b$$" }]);
    expect(parseBlocks("$$\nstill streaming")).toEqual([{ kind: "para", text: "$$\nstill streaming" }]);
    expect(parseBlocks("$$$$")).toEqual([{ kind: "para", text: "$$$$" }]);
  });
});

describe("links between project files", () => {
  const docs = ["README.md", "docs/guide.md", "docs/api/v1.md", "CHANGES.md"];
  test("relative to the viewed file, with ./ and ../ and an anchor", () => {
    expect(resolveDocLink("README.md", "docs/guide.md", docs)).toBe("docs/guide.md");
    expect(resolveDocLink("docs/guide.md", "./api/v1.md#auth", docs)).toBe("docs/api/v1.md");
    expect(resolveDocLink("docs/api/v1.md", "../../README.md", docs)).toBe("README.md");
    expect(resolveDocLink("docs/guide.md", "/CHANGES.md", docs)).toBe("CHANGES.md");
    expect(resolveDocLink("docs/guide.md", "api/v1%2Emd", docs)).toBe("docs/api/v1.md");
  });
  test("not a file link: a URL, an anchor, a file git does not list, a climb above the project", () => {
    for (const h of ["https://example.com/README.md", "mailto:a@b.c", "#intro", "src/app.ts", "../../../README.md", "missing.md", "//host/README.md"]) {
      expect(resolveDocLink("docs/guide.md", h, docs)).toBeNull();
    }
  });
});

describe("document outline", () => {
  test("anchors as GitHub writes them: lowercase, punctuation dropped, repeats numbered, links and code unwrapped", () => {
    const o = outline("# Setup & Run\n\n## Install\n\n## `em` [docs](x.md)\n\n## Install\n\n### Über uns?");
    expect(o.map((h) => [h.level, h.slug])).toEqual([[1, "setup--run"], [2, "install"], [2, "em-docs"], [2, "install-1"], [3, "über-uns"]]);
    expect(o[2]!.text).toBe("em docs");
  });
  test("a heading inside a code fence is not one", () => {
    expect(outline("# Real\n\n```sh\n# comment\n```\n\n## After").map((h) => h.slug)).toEqual(["real", "after"]);
  });
  test("the anchor of a link, decoded and lowercased", () => {
    expect(anchorOf("guide.md#Über%20Uns")).toBe("über uns");
    expect(anchorOf("guide.md")).toBe("");
    expect(anchorOf("#%E0%A4%A")).toBe("");
  });
});

describe("colour in a reply", () => {
  test("a callout takes its title and keeps its body as text; an unclosed or unknown one stays text", () => {
    expect(splitCallouts("before\n:::warning Local Postgres is down\nit **failed**\n- a\n:::\nafter")).toEqual([
      { kind: "text", text: "before" },
      { kind: "callout", name: "warning", title: "Local Postgres is down", body: "it **failed**\n- a" },
      { kind: "text", text: "after" },
    ]);
    expect(splitCallouts(":::tip\nx\n:::")).toEqual([{ kind: "callout", name: "tip", title: "Tip", body: "x" }]);
    expect(splitCallouts(":::note Title\nstill streaming").map((x) => x.kind)).toEqual(["text"]);
    expect(splitCallouts(":::banana\nx\n:::").map((x) => x.kind)).toEqual(["text"]);
  });

  test("a callout holds a code fence, and a ::: inside the fence neither closes nor opens one", () => {
    const body = "run:\n```sh\n:::\n:::tip\nls\n```\ndone";
    expect(splitCallouts(`:::caution Careful\n${body}\n:::`)).toEqual([{ kind: "callout", name: "caution", title: "Careful", body }]);
    expect(splitCallouts("```\n:::note\nx\n:::\n```").map((x) => x.kind)).toEqual(["text"]);
  });

  test("a callout with more colons holds one with fewer", () => {
    const [outer] = splitCallouts("::::note Outer\n:::tip\ninner\n:::\n::::");
    expect(outer).toMatchObject({ kind: "callout", name: "note", body: ":::tip\ninner\n:::" });
  });

  test("headings inside a callout still appear in the outline, once, in order", () => {
    expect(outline("# A\n:::tip\n## B\n:::\n## C").map((h) => h.slug)).toEqual(["a", "b", "c"]);
  });

  test("single-dollar math carries colour, money and shell variables are not math", () => {
    const find = (s: string) => SINGLE_MATH.exec(s)?.[0] ?? null;
    expect(singleMath(find("see $\\textcolor{red}{this}$ now")!)).toBe("\\textcolor{red}{this}");
    expect(find("it costs $5 and $6 later")).toBeNull();
    expect(find("pay $5, then $\\colorbox{yellow}{x}$")).toBe("$\\colorbox{yellow}{x}$");
    expect(singleMath(find("cd $HOME/$PATH")!)).toBeNull();
    expect(singleMath("$$a^2$$")).toBeNull();
  });

  test("coloured words stay ordinary text; real TeX or an odd colour is left to KaTeX", () => {
    expect(tintOf("\\textcolor{red}{two words}")).toEqual({ text: "two words", color: "red" });
    expect(tintOf("\\colorbox{#ffee00}{\\textcolor{black}{marked}}")).toEqual({ text: "marked", bg: "#ffee00", color: "black" });
    expect(tintOf("\\fcolorbox{blue}{yellow}{boxed}")).toEqual({ text: "boxed", border: "blue", bg: "yellow" });
    expect(tintOf("\\textcolor{red}{x^2}")).toBeNull();
    expect(tintOf("\\textcolor{var(--bad)}{x}")).toBeNull();
    expect(tintOf("\\fcolorbox{blue}{boxed}")).toBeNull();
    expect(tintOf("a + b")).toBeNull();
  });
});

describe("splitUrls", () => {
  const urls = (s: string) => splitUrls(s).filter((p) => p.url).map((p) => p.url);
  test("finds a bare address and leaves the sentence's punctuation out of it", () => {
    expect(urls("see https://example.com/a?b=1#c, then http://x.io.")).toEqual(["https://example.com/a?b=1#c", "http://x.io"]);
  });
  test("keeps a balanced paren, drops an unmatched one", () => {
    expect(urls("https://en.wikipedia.org/wiki/Foo_(bar) and (https://example.com/x)")).toEqual(["https://en.wikipedia.org/wiki/Foo_(bar)", "https://example.com/x"]);
  });
  test("rejects a bare scheme and non-http schemes; text round-trips", () => {
    expect(urls("https:// javascript:alert(1) ftp://a.b")).toEqual([]);
    const s = "a https://e.com/x b";
    expect(splitUrls(s).map((p) => p.text).join("")).toBe(s);
  });
});
