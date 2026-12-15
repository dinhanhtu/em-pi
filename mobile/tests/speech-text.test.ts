import { describe, expect, test } from "bun:test";
import { chunks, newMessages, pieces, spokenText } from "../web/src/speechText.ts";

test("markdown is read as words: code named, links shortened, markers dropped", () => {
  const md = "## Done\n\n- **pi-dash:** pushed `97c15d6`\n- see [the docs](https://x.dev/a) or https://y.dev/b\n\n```sh\ngit push\n```\nBye.";
  expect(spokenText(md)).toBe("Done. pi-dash: pushed 97c15d6. see the docs or link. Code block omitted. Bye.");
});

test("a table is read as cells, not as pipes and dashes", () => {
  const said = spokenText("| a | b |\n| --- | --- |\n| 1 | 2 |");
  expect(said).not.toMatch(/[|]|---/);
  expect(said).toMatch(/a.*b.*1.*2/);
});

test("a long message is cut after a sentence end, loses nothing, and no piece passes the limit", () => {
  const text = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
  const parts = chunks(text, 200);
  expect(parts.length).toBeGreaterThan(3);
  expect(parts.every((p) => p.length <= 200)).toBe(true);
  expect(parts.every((p) => p.endsWith("."))).toBe(true);
  expect(parts.join(" ")).toBe(text);
});

test("a word longer than the limit is still cut rather than looping", () => {
  expect(chunks("x".repeat(25), 10)).toEqual(["x".repeat(10), "x".repeat(10), "x".repeat(5)]);
});

const msg = (id: string, kind = "assistant", text = `message ${id}`) => ({ id, kind, text });

test("only agent messages after the last one seen are new", () => {
  const list = [msg("a"), msg("b"), msg("c", "user", "go on"), msg("d"), msg("e", "tool", "bash: ls")];
  expect(newMessages(list, "b")).toEqual({ texts: ["message d"], tail: "e" });
  expect(newMessages(list, "e")).toEqual({ texts: [], tail: "e" });
});

test("older messages loaded above the tail, or a reload that lost the tail, read nothing", () => {
  expect(newMessages([msg("x"), msg("y"), msg("a"), msg("b")], "b").texts).toEqual([]);
  expect(newMessages([msg("x"), msg("y")], "b")).toEqual({ texts: [], tail: "y" });
});

test("a long silence reads only the newest few", () => {
  const list = ["t", "1", "2", "3", "4", "5"].map((id) => msg(id));
  expect(newMessages(list, "t").texts).toEqual(["message 3", "message 4", "message 5"]);
});

describe("pieces", () => {
  test("the first sentence stands alone so speech starts quickly, the rest follow in runs", () => {
    const out = pieces("Both repos are pushed. The second sentence is here. And a third one follows.");
    expect(out[0]).toBe("Both repos are pushed.");
    expect(out.slice(1).join(" ")).toBe("The second sentence is here. And a third one follows.");
  });
  test("text with no early sentence end is still all kept, within the piece size", () => {
    const text = `${"word ".repeat(120)}end.`;
    const out = pieces(text);
    expect(out.join(" ").replace(/\s+/g, " ")).toBe(text.trim());
    expect(out.every((p) => p.length <= 260)).toBe(true);
  });
  test("nothing gives no pieces", () => expect(pieces("  ")).toEqual([]));
});
