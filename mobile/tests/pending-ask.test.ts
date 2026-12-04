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
  const call = (id: string, questions: unknown) =>
    JSON.stringify({ type: "message", message: { role: "assistant", content: [{ type: "text", text: "hm" }, { type: "toolCall", id, name: "ask", arguments: { questions } }] } });
  const q = [{ id: "scope", question: "Which stages does it deliver?", options: [{ label: "P1 only" }, { label: "P1+P2", description: "more" }] }];

  test("names the open ask's question and choices", () => {
    const tail = [call("a", q), start("a", "ask")].join("\n");
    expect(pendingAskInfo(tail, NOW)).toEqual({ question: "Which stages does it deliver?", options: ["P1 only", "P1+P2"] });
  });

  test("with several open asks it is the newest one", () => {
    const tail = [call("a", [{ question: "old?" }]), start("a", "ask"), call("b", [{ question: "new?" }]), start("b", "ask")].join("\n");
    expect(pendingAskInfo(tail, NOW)?.question).toBe("new?");
  });

  test("an ask whose call is cut off is still open, just without its words", () => {
    expect(pendingAskInfo(start("a", "ask"), NOW)).toEqual({ question: "", options: [] });
    expect(pendingAskInfo([call("a", q), start("a", "ask"), result("a")].join("\n"), NOW)).toBeNull();
  });
});
