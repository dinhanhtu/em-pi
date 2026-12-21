import { describe, expect, test } from "bun:test";
import { searchHit, searchPanes } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";

const pane = (over: Partial<Pane>): Pane => ({ paneId: "%1", target: "0:1.0", session: "0", windowName: "", command: "omp", cwd: "/home/u/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: 0, preview: "", collabLink: null, pinnedAt: null, mutedUntil: null, watching: false, ...over });
const ids = (ps: Pane[]) => ps.map((p) => p.paneId);

const panes = [
  pane({ paneId: "%1", cwd: "/home/u/em-pi", name: "dashboard work", lastPrompt: "add a search box" }),
  pane({ paneId: "%2", cwd: "/home/u/koufu-v1", target: "0:2.1", lastReply: "Tests pass after the fix." }),
  pane({ paneId: "%3", cwd: "/home/u/koufu-v1", target: "0:3.0", agent: "claude", status: "attention" }),
  pane({ paneId: "%4", cwd: "/home/u/notes", agent: null, command: "nvim" }),
];

describe("searchPanes", () => {
  test("finds an unnamed pane by its session title, and no pane whose title the card does not show", () => {
    const titled = [pane({ paneId: "%7", sessionTitle: "PKF86: Review the SRS" }), pane({ paneId: "%8", name: "mine", sessionTitle: "PKF86: Review the SRS" })];
    expect(ids(searchPanes(titled, "srs review"))).toEqual(["%7"]);
    expect(searchHit(titled[0]!, "srs")).toBeNull(); // it is on the card, so no hit line
  });
  test("an empty or blank query keeps every pane, in order", () => {
    expect(ids(searchPanes(panes, ""))).toEqual(["%1", "%2", "%3", "%4"]);
    expect(ids(searchPanes(panes, "   "))).toEqual(["%1", "%2", "%3", "%4"]);
  });
  test("finds by the name given to it, the project folder, the target, the agent and the status", () => {
    expect(ids(searchPanes(panes, "dashboard"))).toEqual(["%1"]);
    expect(ids(searchPanes(panes, "KOUFU"))).toEqual(["%2", "%3"]);
    expect(ids(searchPanes(panes, "0:3.0"))).toEqual(["%3"]);
    expect(ids(searchPanes(panes, "claude"))).toEqual(["%3"]);
    expect(ids(searchPanes(panes, "attention"))).toEqual(["%3"]);
  });
  test("finds by words from what you asked or what the agent said", () => {
    expect(ids(searchPanes(panes, "search box"))).toEqual(["%1"]);
    expect(ids(searchPanes(panes, "tests pass"))).toEqual(["%2"]);
  });
  test("finds words from deep in the last reply and on the pane's screen, past what the card shows", () => {
    const long = [...panes, pane({ paneId: "%6", lastReply: "Done.\u2026", lastReplyMd: `Done. ${"x ".repeat(200)}the flaky websocket test was the cause`, preview: "$ cargo build\nCompiling zebra-crate" })];
    expect(ids(searchPanes(long, "flaky websocket"))).toEqual(["%6"]);
    expect(ids(searchPanes(long, "zebra-crate"))).toEqual(["%6"]);
  });
  test("searchHit shows the word where the card hides it, and nothing when the card already shows it", () => {
    const p = pane({ paneId: "%7", lastPrompt: "fix the build", lastReply: "Done.\u2026", lastReplyMd: `Done. ${"x ".repeat(100)}the Flaky\nWebsocket test was the cause ${"y ".repeat(100)}`, preview: "$ cargo build\nCompiling zebra-crate" });
    const deep = searchHit(p, "flaky");
    expect(deep?.where).toBe("reply");
    expect(deep?.hit).toBe("Flaky");
    expect(deep?.before.startsWith("\u2026")).toBe(true);
    expect(deep?.after.startsWith(" Websocket test")).toBe(true);
    expect(searchHit(p, "zebra")?.where).toBe("screen");
    expect(searchHit(p, "build")).toBeNull();
    expect(searchHit(p, "")).toBeNull();
  });
  test("every word has to match, in any order, and nothing matching gives an empty list", () => {
    expect(ids(searchPanes(panes, "koufu claude"))).toEqual(["%3"]);
    expect(ids(searchPanes(panes, "claude koufu"))).toEqual(["%3"]);
    expect(searchPanes(panes, "koufu dashboard")).toEqual([]);
  });
  test("a pane with no agent, prompt or reply still has its folder to be found by", () => {
    expect(ids(searchPanes(panes, "notes"))).toEqual(["%4"]);
  });
  test("typing the Alibaba provider finds the panes running on it", () => {
    const withModel = [...panes, pane({ paneId: "%5", context: { tokens: 10, window: null, model: "qwen3.8-max", provider: "alibaba-token-plan" } })];
    expect(ids(searchPanes(withModel, "alibaba"))).toEqual(["%5"]);
  });
});
