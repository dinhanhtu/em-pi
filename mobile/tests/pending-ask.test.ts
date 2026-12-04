import { describe, expect, test } from "bun:test";
import { pendingAsk, pendingAskInfo } from "../pending-ask.ts";
import { inferStatus } from "../status.ts";

const NOW = Date.parse("2026-12-03T10:00:00Z");
const start = (id: string, tool: string, at = "2026-12-03T09:59:00Z") =>
  JSON.stringify({ type: "custom", customType: "tool_execution_start", data: { toolCallId: id, toolName: tool, startedAt: at } });
const result = (id: string) => JSON.stringify({ type: "message", message: { role: "toolResult", toolCallId: id, toolName: "ask" } });

describe("pendingAsk", () => {
  test("an ask with no result is waiting on you", () => {
    expect(pendingAsk([start("a", "bash"), result("a"), start("b", "ask")].join("\n"), NOW)).toBe(true);
  });

  test("answered asks and other tools do not count", () => {
    expect(pendingAsk([start("b", "ask"), result("b")].join("\n"), NOW)).toBe(false);
    expect(pendingAsk(start("c", "bash"), NOW)).toBe(false);
  });

  test("an earlier unanswered ask does not hide a later answered one", () => {
    expect(pendingAsk([start("x", "ask"), start("y", "ask"), result("y")].join("\n"), NOW)).toBe(true);
  });

  test("an ask abandoned a day ago (crashed session) is ignored, and a cut-off first line is skipped", () => {
    expect(pendingAsk(start("old", "ask", "2026-12-01T09:00:00Z"), NOW)).toBe(false);
    expect(pendingAsk(`ial":"x"}}\n${start("z", "ask")}`, NOW)).toBe(true);
  });
});

test("an open ask beats both a busy screen and a quiet one", () => {
  expect(inferStatus("working...", true, true)).toBe("attention");
  expect(inferStatus("all done", false, true)).toBe("attention");
  expect(inferStatus("all done", false, false)).toBe("idle");
});

describe("pendingAskInfo", () => {
  const html = '<form><fieldset><legend>Which stages?</legend><label><input type="radio" name="s" value="a"> P1 only</label><label><input type="radio" name="s" value="b"> P1+P2</label></fieldset></form>';
  const call = (id: string, h: string) =>
    JSON.stringify({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "hm" }, { type: "toolCall", id, name: "ask", arguments: { i: "x", html: h } }] } });

  test("reads the open ask's form", () => {
    const info = pendingAskInfo([call("a", html), start("a", "ask")].join("\n"), NOW);
    expect(info?.id).toBe("a");
    expect(info?.form.fields.map((f) => [f.question, f.options.map((o) => o.label)])).toEqual([["Which stages?", ["P1 only", "P1+P2"]]]);
  });

  test("with several open asks it is the newest one", () => {
    const tail = [call("a", html.replace("Which stages?", "old?")), start("a", "ask"), call("b", html.replace("Which stages?", "new?")), start("b", "ask")].join("\n");
    expect(pendingAskInfo(tail, NOW)?.form.fields[0]?.question).toBe("new?");
  });

  test("an ask whose call is cut off is still open, just without its form", () => {
    expect(pendingAskInfo(start("a", "ask"), NOW)).toEqual({ id: "a", form: { fields: [], supported: false } });
    expect(pendingAskInfo([call("a", html), start("a", "ask"), result("a")].join("\n"), NOW)).toBeNull();
  });
});
