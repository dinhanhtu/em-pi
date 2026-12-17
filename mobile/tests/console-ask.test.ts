import { describe, expect, test } from "bun:test";
import { agentAsk, consoleGone } from "../web/src/consoleLogic.ts";

describe("console ask agent", () => {
  test("names the command, how it ended, and the selected output", () => {
    const m = agentAsk("head -c 24 /dev/urandom", 1, "tr: extra operand 'keytool'");
    expect(m).toContain("head -c 24 /dev/urandom");
    expect(m).toContain("failed (exit 1)");
    expect(m).toContain("tr: extra operand 'keytool'");
    expect(m.endsWith(" Please fix it.")).toBe(true);
  });

  test("flattens a multi-line log onto the one line the agent takes", () => {
    expect(agentAsk("ls", null, "a\nb\n  c")).toContain("a b c");
  });

  test("keeps the tail of a too-long log and stays under the limit", () => {
    const m = agentAsk("make", 2, `${"x".repeat(5000)} BOOM`, 4000);
    expect(m.length).toBeLessThanOrEqual(4000);
    expect(m).toContain("BOOM");
    expect(m).toContain("\u2026");
  });

  test("says finished, not failed, when the run exited clean", () => {
    expect(agentAsk("ls", 0, "file")).toContain("finished");
  });
});

describe("console gone", () => {
  test("only a 404 (the pane closed) stops the polling; a blip or a restart keeps it", () => {
    expect(consoleGone(Object.assign(new Error("Pane no longer exists."), { status: 404 }))).toBe(true);
    expect(consoleGone(Object.assign(new Error("busy"), { status: 429 }))).toBe(false);
    expect(consoleGone(Object.assign(new Error("down"), { blip: true }))).toBe(false);
    expect(consoleGone(null)).toBe(false);
  });
});
