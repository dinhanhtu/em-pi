import { describe, expect, test } from "bun:test";
import { grammarFor } from "../steward/grammar.ts";
import { askModel } from "../steward/llama.ts";
import { buildShown } from "../steward/prompt.ts";
import { indexOf } from "../steward/retrieve.ts";
import { CATALOG, WORLD } from "./fixture.ts";

const entry = (id: string) => CATALOG.find((c) => c.id === id)!;
const rule = (g: string, name: string): string => g.split("\n").find((l) => l.startsWith(`${name} ::=`)) ?? "";

describe("grammarFor", () => {
  test("names only the tools and skills that were shown, never the rest of the catalog", () => {
    const g = grammarFor(WORLD, [entry("em restart"), entry("skill archify")]);
    expect(rule(g, "call")).toContain("em restart");
    expect(rule(g, "call")).not.toContain("security-scan");
    expect(rule(g, "skill")).toContain('\\"archify\\"');
    expect(rule(g, "skill")).not.toContain("sdd-fix");
  });

  test("leaves out a decision that has nothing to choose from, but always allows asking", () => {
    const g = grammarFor({ ...WORLD, panes: [], docs: [] }, [entry("skill archify")]);
    expect(g).toContain("root ::= ask | start");
    expect(g).not.toContain("forward");
    expect(g).not.toContain("show ::=");
    expect(g).not.toContain("call ::=");
  });

  test("a tool's required arguments must each be written once before the object may end; a tool with none takes none", () => {
    const g = grammarFor(WORLD, [entry("POST /api/panes/:id/send"), entry("em restart")]);
    expect(rule(g, "call")).toContain('\\"args\\":{}}');
    // two required names, so four states; the object ends only in the last one
    expect(rule(g, "a0-end0")).toBe('a0-end0 ::= "," a0-0');
    expect(rule(g, "a0-end3")).toBe('a0-end3 ::= ""');
    expect(rule(g, "a0-0")).toContain("pair-0-0 a0-end1");
    expect(rule(g, "a0-0")).toContain("pair-0-1 a0-end2");
    expect(rule(g, "a0-3")).toBe("");
  });

  test("an optional argument may be left out or repeated at any point, and the training-time `root` is not offered", () => {
    const g = grammarFor(WORLD, [{ ...entry("em security-scan"), args: [{ name: "path", optional: true }, { name: "root", optional: true }] }]);
    expect(rule(g, "call")).toContain("(a0-0)?");
    expect(rule(g, "a0-end0")).toBe('a0-end0 ::= ("," a0-0)?');
    expect(g).not.toContain("root\\\"");
  });

  test("an id with a quote or a backslash is escaped so the grammar still parses as one terminal", () => {
    const g = grammarFor({ ...WORLD, docs: ['The "odd" one'] }, []);
    expect(rule(g, "show")).toContain('The \\\\\\"odd\\\\\\" one');
  });
});

describe("askModel", () => {
  const reply = (body: unknown, ok = true): typeof fetch => (async () => ({ ok, status: ok ? 200 : 503, json: async () => body })) as unknown as typeof fetch;

  test("sends the prompt with a grammar made from the candidates that prompt lists", async () => {
    let sent: { prompt: string; grammar: string; temperature: number } | undefined;
    const spy = (async (_u: string, init: RequestInit) => {
      sent = JSON.parse(init.body as string);
      return { ok: true, status: 200, json: async () => ({ content: '{"do":"ask","why":"what_to_do"}' }) };
    }) as unknown as typeof fetch;
    const ix = indexOf(CATALOG);
    const got = await askModel("http://x", "restart the workspace server", WORLD, ix, spy);
    const { prompt, shown } = buildShown("restart the workspace server", WORLD, ix);
    expect(got).toEqual({ do: "ask", why: "what_to_do" });
    expect(sent?.prompt).toBe(prompt);
    expect(sent?.grammar).toBe(grammarFor(WORLD, shown));
    expect(sent?.temperature).toBe(0);
  });

  test("hands on text that is not JSON as it is, and fails loudly when the server does", async () => {
    expect(await askModel("http://x", "hi", WORLD, undefined, reply({ content: "{\"do\":" }))).toBe('{"do":');
    await expect(askModel("http://x", "hi", WORLD, undefined, reply({}, false))).rejects.toThrow("503");
  });
});
