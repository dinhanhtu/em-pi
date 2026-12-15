import { expect, test } from "bun:test";
import { chunks, spokenText } from "../web/src/speechText.ts";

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
