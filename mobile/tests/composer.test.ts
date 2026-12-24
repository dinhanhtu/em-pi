import { describe, expect, test } from "bun:test";
import { composerText, stripComposer } from "../composer.ts";
import { inferStatus } from "../status.ts";

const RULE = "─".repeat(60);
const screen = (composer: string[]) => ["agent said hello", " 2026-12-03 17:31  Δ 2m", RULE, ...composer, RULE, "  high Sonnet 5.5 · ~/Develop/em", "💬 em http://127.0.0.1:1"].join("\n");

describe("stripComposer", () => {
  test("drops a predicted next message between the rules but keeps the rules and status line", () => {
    const out = stripComposer(screen([" check ghost"]));
    expect(out).not.toContain("check ghost");
    expect(out.split("\n")).toEqual(["agent said hello", " 2026-12-03 17:31  Δ 2m", RULE, RULE, "  high Sonnet 5.5 · ~/Develop/em", "💬 em http://127.0.0.1:1"]);
  });

  test("drops a multi-line draft, and leaves an empty composer alone", () => {
    expect(stripComposer(screen([" line one", " line two", " line three"]))).not.toContain("line two");
    const empty = screen([]);
    expect(stripComposer(empty)).toBe(empty);
  });

  test("leaves text without a composer, or with distant rules, untouched", () => {
    expect(stripComposer("no rules here\n$ ls")).toBe("no rules here\n$ ls");
    const far = [RULE, ...Array<string>(20).fill("body"), RULE].join("\n");
    expect(stripComposer(far)).toBe(far);
  });

  test("a prediction that reads like a question no longer marks the pane needs-you", () => {
    const shown = screen([" Do you want to proceed? (y/n)"]);
    expect(inferStatus(shown, false)).toBe("attention");
    expect(inferStatus(stripComposer(shown), false)).toBe("idle");
  });
});

describe("composerText", () => {
  const rule = "─".repeat(30);
  test("returns what sits between the last two rules, and null when there is no composer", () => {
    expect(composerText(["out", rule, "draft one", "draft two", rule, "status"].join("\n"))).toBe("draft one\ndraft two");
    expect(composerText("$ ls\nfile")).toBeNull();
  });
});
