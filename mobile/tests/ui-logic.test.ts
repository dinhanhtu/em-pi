import { describe, expect, test } from "bun:test";
import { fenceLang, filterPins, isCollapsibleReply, otherWaitingNotice, panesPollMs, panelHealthAnswer, PANEL_RELOAD_SETTLE_MS, panelReloadHint, panelRetryHint, pcPanelNote, piAutoLabel, piAutoRefreshDue, PI_AUTO_MS, PI_TOUCH_HOLD_MS, pinProjects, validChoice } from "../web/src/logic.ts";
import { parseAnsi } from "../web/src/ansi.ts";
import { parseHash } from "../web/src/hash.ts";
import { paneGone, badPaneId, sessionGone, totalsNote, tokenSplit, lastSplit, countdownLabel, filterProjects, highlightParts, searchedPercent, scrollEnds, olderOnTop, fitFont, fitWithin, plainScreen, recentImages, screenCols, mergeLatest, totalsLabel, totalsSummary, sessionsLine, summarizeSessions, compact, filterPanes, filterSessions, folderLabel, recentSubAgents, countRows, shortModel, usageLine, money, projectOf, sizeLabel, sortPanes, paneNeighbour, sumTotals, timeAgo, pinSnippet, pinWho, rankSub, bumpFont, filterTasks, taskPrompt, agentTargets, badReply, quietMiss, taskFacts, attachFailure, openFailNote, mayStillRun, openBlipNote, openRan, openHint } from "../web/src/logic.ts";
import type { Pane, SessionRow, Task } from "../web/src/types.ts";
import { inferStatus } from "../status.ts";
import { APPROVAL_AGENTS } from "../approval.ts";
import { canApprove, rexPane } from "../web/src/logic.ts";

const pane = (over: Partial<Pane>): Pane => ({
  paneId: "%1", target: "0:1.1", session: "s", windowName: "w", command: "omp", cwd: "/home/u/Develop/em", focused: false,
  isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: 0, preview: "", collabLink: null, pinnedAt: null, mutedUntil: null, watching: false, ...over,
});

describe("inferStatus", () => {
  test("changing output is working, whatever it says", () => {
    expect(inferStatus("Do you want to proceed? (y/n)", true)).toBe("working");
  });
  test("quiet output ending in a question needs you", () => {
    expect(inferStatus("edit file\nDo you want to proceed? (y/n)\n", false)).toBe("attention");
    expect(inferStatus("Allow this command to run?", false)).toBe("attention");
  });
  test("quiet output without a question is idle; old questions scrolled away do not count", () => {
    expect(inferStatus("Done.\n", false)).toBe("idle");
    const old = "Proceed? (y/n)\n" + Array.from({ length: 12 }, (_, i) => `line ${i}`).join("\n");
    expect(inferStatus(old, false)).toBe("idle");
  });
});

describe("pane list logic", () => {
  test("what waits on a person first (a question, then a finished agent), then working, newest first inside a group", () => {
    const sorted = sortPanes([
      pane({ paneId: "%idle-new", status: "idle", lastChange: 900 }),
      pane({ paneId: "%work", status: "working", lastChange: 500 }),
      pane({ paneId: "%idle-old", status: "idle", lastChange: 100 }),
      pane({ paneId: "%ask", status: "attention", lastChange: 1 }),
    ]);
    expect(sorted.map((p) => p.paneId)).toEqual(["%ask", "%idle-new", "%idle-old", "%work"]);
  });
  test("pinned panes lead in the order they were pinned, whatever their status; the rest keep their order", () => {
    const sorted = sortPanes([
      pane({ paneId: "%ask", status: "attention", lastChange: 9 }),
      pane({ paneId: "%pin-late", status: "idle", pinnedAt: 300 }),
      pane({ paneId: "%idle", status: "idle", lastChange: 5 }),
      pane({ paneId: "%pin-early", status: "working", pinnedAt: 100 }),
    ]);
    expect(sorted.map((p) => p.paneId)).toEqual(["%pin-early", "%pin-late", "%ask", "%idle"]);
  });
  test("sorting does not mutate its input; agents-only hides plain panes", () => {
    const input = [pane({ paneId: "%b", agent: null }), pane({ paneId: "%a" })];
    expect(filterPanes(input, false).map((p) => p.paneId)).toEqual(["%a"]);
    expect(filterPanes(input, true)).toHaveLength(2);
    sortPanes(input);
    expect(input[0]!.paneId).toBe("%b");
  });
  test("project is the last path segment", () => {
    expect(projectOf("/home/u/Develop/em")).toBe("em");
    expect(projectOf("/")).toBe("/");
  });
  test("the arrows step to the pane beside this one, and none at either end or off the list", () => {
    const order = ["%pin", "%ask", "%idle"];
    expect(paneNeighbour(order, "%pin", 1)).toBe("%ask");
    expect(paneNeighbour(order, "%ask", 1)).toBe("%idle");
    expect(paneNeighbour(order, "%idle", 1)).toBeNull();
    expect(paneNeighbour(order, "%ask", -1)).toBe("%pin");
    expect(paneNeighbour(order, "%pin", -1)).toBeNull();
    // No list yet (a notification's link opened the app on this pane) or a closed pane's id: no arrow, rather than a guess.
    expect(paneNeighbour([], "%ask", 1)).toBeNull();
    expect(paneNeighbour(order, "%gone", 1)).toBeNull();
  });
  test("time and size labels", () => {
    expect(timeAgo(0, 30_000)).toBe("now");
    expect(timeAgo(0, 5 * 60_000)).toBe("5m");
    expect(timeAgo(0, 3 * 3_600_000)).toBe("3h");
    expect(timeAgo(0, 2 * 86_400_000)).toBe("2d");
    expect(sizeLabel(2 * 1048576)).toBe("2.0 MB");
    expect(sizeLabel(10)).toBe("1 KB");
  });
});

describe("session filtering", () => {
  const row = (id: string, agent: "omp" | "agy", title: string, project: string): SessionRow => ({ id, agent, title, project, cwd: `/x/${project}`, updated: 0, size: 1 });
  const rows = [row("1", "omp", "Fix login bug", "koufu-v1"), row("2", "agy", "Statusline setup", "NixOS"), row("3", "omp", "Disk cleanup", "em")];
  test("agent chip and search combine", () => {
    expect(filterSessions(rows, "agy", "").map((r) => r.id)).toEqual(["2"]);
    expect(filterSessions(rows, "all", "KOUFU").map((r) => r.id)).toEqual(["1"]);
    expect(filterSessions(rows, "omp", "cleanup").map((r) => r.id)).toEqual(["3"]);
    expect(filterSessions(rows, "agy", "cleanup")).toEqual([]);
  });
  test("search reaches sub-agents at any depth", () => {
    const nested = { ...row("4", "omp", "Parent", "em"), children: [{ ...row("5", "omp", "Scout", "em"), children: [row("6", "omp", "Deep worker", "em")] }] };
    expect(filterSessions([...rows, nested], "all", "deep worker").map((r) => r.id)).toEqual(["4"]);
  });
  test("search also matches the path", () => {
    expect(filterSessions(rows, "all", "/x/nixos").map((r) => r.id)).toEqual(["2"]);
  });
});

describe("usageLine", () => {
  test("model, input and output tokens and cost, with whatever is missing left out", () => {
    expect(usageLine({ model: "anthropic/claude-sonnet-4-6", input: 12_300, output: 450, cost: 0.3012 })).toBe("sonnet-4-6 · in 12.3K · out 450 · $0.301");
    expect(usageLine({ model: "claude-haiku-4-5-20251001", input: 0, output: 900 })).toBe("haiku-4-5 · in 0 · out 900");
    expect(usageLine({ input: 5, output: 1 })).toBe("in 5 · out 1"); // agy and Claude Code rows have no price
    expect(usageLine({ input: 5, output: 1, cost: 1.5, costEst: true })).toBe("in 5 · out 1 · ~$1.50"); // allocated or priced, not recorded
    expect(usageLine({ input: 5, output: 1, cost: 0.2, costEst: true, costPartial: true })).toBe("in 5 · out 1 · ~$0.200+"); // some requests had no rate
    expect(usageLine({})).toBe("");
    expect(shortModel("gemini-3-pro")).toBe("gemini-3-pro");
  });
});

describe("recentSubAgents", () => {
  const DAY = 86_400_000;
  const now = 100 * DAY;
  const at = (id: string, daysAgo: number, children: SessionRow[] = []): SessionRow => ({ id, agent: "omp", title: id, project: "p", cwd: "/x/p", size: 1, updated: now - daysAgo * DAY, children: children.length ? children : undefined });
  const ids = (rs: SessionRow[]): string[] => rs.map((r) => r.id);
  test("only the last three days, newest first", () => {
    const rows = [at("old", 5), at("a", 2), at("b", 0.5), at("edge", 3.5)];
    expect(ids(recentSubAgents(rows, false, now))).toEqual(["b", "a"]);
    expect(ids(recentSubAgents(rows, true, now))).toEqual(["b", "a", "edge", "old"]);
  });
  test("an old sub-agent stays when one below it is recent, and nested levels sort too", () => {
    const rows = [at("lead", 9, [at("x", 2), at("y", 1), at("z", 8)]), at("solo", 0.1)];
    const shown = recentSubAgents(rows, false, now);
    expect(ids(shown)).toEqual(["solo", "lead"]);
    expect(ids(shown[1]!.children!)).toEqual(["y", "x"]);
    expect(countRows(rows) - countRows(shown)).toBe(1); // z
    expect(recentSubAgents([at("gone", 9, [at("gone2", 8)])], false, now)).toEqual([]);
  });
});

describe("parseAnsi", () => {
  test("applies colour and bold, resets, and keeps text order", () => {
    const spans = parseAnsi("a\x1b[1;31mred\x1b[0m b");
    expect(spans.map((s) => s.text)).toEqual(["a", "red", " b"]);
    expect(spans[1]!.style).toEqual({ bold: true, fg: "var(--ansi-1)" });
    expect(spans[2]!.style).toEqual({});
  });
  test("256-colour and truecolour", () => {
    expect(parseAnsi("\x1b[38;5;196mx")[0]!.style.fg).toBe("rgb(255,0,0)");
    expect(parseAnsi("\x1b[48;2;1;2;3mx")[0]!.style.bg).toBe("rgb(1,2,3)");
    expect(parseAnsi("\x1b[38;5;240mx")[0]!.style.fg).toBe("rgb(88,88,88)");
  });
  test("non-colour escapes are dropped and never leak as text", () => {
    const text = parseAnsi("\x1b[2J\x1b[H\x1b]0;title\x07hello\x1b[?25l \x1b(Bworld")
      .map((s) => s.text)
      .join("");
    expect(text).not.toContain("\x1b");
    expect(text).toContain("hello");
    expect(text).toContain("world");
  });
  test("HTML in terminal output stays plain text", () => {
    expect(parseAnsi("<img src=x onerror=1>")[0]!.text).toBe("<img src=x onerror=1>");
  });
});

describe("transcript grouping", () => {
  const e = (id: string, kind: "user" | "assistant" | "tool" | "result"): import("../web/src/types.ts").Entry => ({ id, ts: "", kind, text: id });
  test("runs of tool calls and results collapse; messages stay separate", async () => {
    const { groupEntries } = await import("../web/src/logic.ts");
    const blocks = groupEntries([e("u", "user"), e("t1", "tool"), e("r1", "result"), e("t2", "tool"), e("a", "assistant"), e("t3", "tool")]);
    expect(blocks.map((b) => (b.type === "tools" ? `tools:${b.entries.map((x) => x.id).join(",")}` : b.entry.id))).toEqual(["u", "tools:t1,r1,t2", "a", "tools:t3"]);
  });
  test("a tool call with images stays out of the fold and splits the run around it", async () => {
    const { groupEntries } = await import("../web/src/logic.ts");
    const shot = { ...e("t2", "tool"), images: ["/x.png"] };
    const blocks = groupEntries([e("t1", "tool"), shot, e("t3", "tool"), e("r3", "result")]);
    expect(blocks.map((b) => (b.type === "tools" ? `tools:${b.entries.map((x) => x.id).join(",")}` : b.entry.id))).toEqual(["tools:t1", "t2", "tools:t3,r3"]);
  });
  test("just-now label reads naturally", async () => {
    const { agoLabel } = await import("../web/src/logic.ts");
    expect(agoLabel(0, 10_000)).toBe("just now");
    expect(agoLabel(0, 120_000)).toBe("2m ago");
  });
});

describe("stats formatting", () => {
  test("compact scales counts", () => {
    expect([compact(950), compact(1200), compact(15_300), compact(3_500_000), compact(1_043_299_130)]).toEqual(["950", "1.2K", "15.3K", "3.5M", "1B"]);
  });
  test("money keeps precision for small amounts", () => {
    expect([money(262.7), money(12.345), money(0.248), money(0)]).toEqual(["$263", "$12.35", "$0.248", "$0"]);
  });
  test("folderLabel drops the encoded Develop prefix", () => {
    expect([folderLabel("-Develop-koufu-v1"), folderLabel("-Develop-Hyprland-NixOS-Hyprland"), folderLabel("-tmp-x")]).toEqual(["koufu-v1", "Hyprland-NixOS-Hyprland", "tmp-x"]);
  });
});

describe("sessionsLine", () => {
  test("totals on one line; says agy has no price, and how many per agent were loaded", () => {
    expect(sessionsLine({ count: 198, cost: 9857.4, tokens: 23_200_000_000, unpriced: true }, 100)).toBe("198 sessions · $9857 (agy has no price) · 23.2B tokens incl. cached · latest 100 per agent");
    expect(sessionsLine({ count: 1, cost: 2.5, tokens: 900, unpriced: false }, null)).toBe("1 session · $2.50 · 900 tokens incl. cached");
    expect(sessionsLine({ count: 4, cost: 0, tokens: 5000, unpriced: true }, null)).toBe("4 sessions · no price (agy has none) · 5K tokens incl. cached");
  });
});

describe("summarizeSessions", () => {
  const row = (agent: "omp" | "agy" | "claude", cost?: number, tokens?: number) => ({ id: agent, agent, project: "p", cwd: "", title: "t", updated: 0, size: 0, cost, tokens });

  test("adds cost and tokens, treating missing values as zero, and flags unpriced agy rows", () => {
    expect(summarizeSessions([row("omp", 1.5, 100), row("claude", undefined, 50), row("agy", undefined, 25)])).toEqual({ count: 3, cost: 1.5, tokens: 175, unpriced: true });
    expect(summarizeSessions([row("omp", 2, 10)]).unpriced).toBe(false);
    expect(summarizeSessions([])).toEqual({ count: 0, cost: 0, tokens: 0, unpriced: false });
  });
});

describe("totalsLabel", () => {
  test("shows cost and tokens, tokens alone when the agent has no price", () => {
    expect(totalsLabel({ cost: 148.6, tokens: 570_272_020 })).toBe("$149 · 570M tokens");
    expect(totalsLabel({ cost: null, tokens: 52_104_993 })).toBe("52.1M tokens");
    expect(totalsLabel({ cost: 0, tokens: 900 })).toBe("900 tokens");
  });
});

describe("lastSplit", () => {
  test("names the last reply's fresh input, output and cache", () => {
    expect(lastSplit({ input: 2, output: 900, cache: 168_012 })).toBe("latest in 2 · out 900 · cache 168K");
    expect(lastSplit({ input: 0, output: 0, cache: 0 })).toBe("latest in 0 · out 0 · cache 0");
  });
});

describe("tokenSplit", () => {
  test("splits a session's tokens into fresh input, output and cache; nothing where the agent logs no split", () => {
    expect(tokenSplit({ tokens: 711_000_000, input: 2_100_000, output: 1_300_000 })).toBe("in 2.1M · out 1.3M · cache 708M");
    expect(tokenSplit({ tokens: 3000, input: 2000, output: 1000 })).toBe("in 2K · out 1K");
    expect(tokenSplit({ tokens: 52_000_000 })).toBe("");
    expect(tokenSplit({ tokens: 900, input: 0, output: 0 })).toBe("");
  });
});

describe("recentImages", () => {
  const e = (id: string, images?: string[]) => ({ id, ts: "", kind: "user" as const, text: "", images });

  test("keeps the newest images in order without repeats, and nothing when there are none", () => {
    expect(recentImages([e("1", ["a", "b"]), e("2"), e("3", ["b", "c"])])).toEqual(["a", "b", "c"]);
    expect(recentImages([e("1", ["a", "b", "c", "d"])], 2)).toEqual(["c", "d"]);
    expect(recentImages([e("1")])).toEqual([]);
  });
});

describe("following a live transcript", () => {
  const m = (...ids: string[]) => ids.map((id) => ({ id, ts: "", kind: "assistant" as const, text: id }));
  const ids = (es: { id: string }[]) => es.map((e) => e.id);

  test("new messages are added after the ones shown, once, and earlier ones the reader paged back to stay", () => {
    expect(ids(mergeLatest(m("1", "2", "3"), m("2", "3", "4", "5")))).toEqual(["1", "2", "3", "4", "5"]);
  });

  test("nothing new keeps the very same list, so nothing re-renders or scrolls", () => {
    const shown = m("1", "2");
    expect(mergeLatest(shown, m("1", "2"))).toBe(shown);
  });

  test("more new messages than a page holds start over from the newest page instead of leaving a hole", () => {
    expect(ids(mergeLatest(m("1", "2"), m("8", "9")))).toEqual(["8", "9"]);
  });

  test("an empty view takes the page as it is", () => {
    expect(ids(mergeLatest([], m("4", "5")))).toEqual(["4", "5"]);
  });
});

describe("scaling a picture before upload", () => {
  test("a large one is brought inside the limit keeping its proportions", () => {
    expect(fitWithin(4000, 3000, 2048)).toEqual({ w: 2048, h: 1536 });
    expect(fitWithin(3000, 4000, 2048)).toEqual({ w: 1536, h: 2048 });
  });

  test("a small one is never enlarged, and a thin one never rounds to nothing", () => {
    expect(fitWithin(800, 600, 2048)).toEqual({ w: 800, h: 600 });
    expect(fitWithin(10000, 1, 2048)).toEqual({ w: 2048, h: 1 });
  });
});

describe("fitting a terminal screen on a phone", () => {
  test("the width is the longest line, trailing spaces and colour codes not counted", () => {
    expect(screenCols("ab\n\x1b[31mred line\x1b[0m   \nx")).toBe(8);
    expect(screenCols("")).toBe(0);
  });

  test("a narrow screen grows to fill the width, a wide one shrinks to fit, a very wide one stops at the smallest size", () => {
    expect(fitFont(366, 40)).toBe(15); // 366 / (40 * 0.6) = 15.25
    expect(fitFont(366, 20)).toBe(16); // never past 16
    expect(fitFont(366, 60)).toBe(10); // 366 / (60 * 0.6) = 10.1
    expect(fitFont(366, 100)).toBe(8); // would be 6.1: stops at 8 and scrolls sideways
  });

  test("wrapping never goes under 12 px, and an unmeasured screen is 12 px", () => {
    expect(fitFont(366, 100, 12)).toBe(12);
    expect(fitFont(366, 40, 12)).toBe(15);
    expect(fitFont(366, 0)).toBe(12);
    expect(fitFont(0, 80)).toBe(12);
    expect(fitFont(0, 80, 8, 10)).toBe(10);
  });
});

describe("screen text to copy", () => {
  test("colour codes are gone, trailing spaces and the blank lines at the end are cut, inner blank lines stay", () => {
    expect(plainScreen("\x1b[31mred\x1b[0m   \n\n  indented\n   \n\n")).toBe("red\n\n  indented");
    expect(plainScreen("")).toBe("");
  });
});

describe("scrollEnds", () => {
  test("a box scrolled to the top is at the top only", () => {
    expect(scrollEnds(0, 1000, 400)).toEqual({ atTop: true, atBottom: false });
  });
  test("a box in the middle is at neither end", () => {
    expect(scrollEnds(300, 1000, 400)).toEqual({ atTop: false, atBottom: false });
  });
  test("close to an end counts as at it, so a small drift does not show the button", () => {
    expect(scrollEnds(47, 1000, 400).atTop).toBe(true);
    expect(scrollEnds(48, 1000, 400).atTop).toBe(false);
    expect(scrollEnds(553, 1000, 400).atBottom).toBe(true);
    expect(scrollEnds(551, 1000, 400).atBottom).toBe(false);
  });
  test("text that fits without scrolling is at both ends", () => {
    expect(scrollEnds(0, 300, 400)).toEqual({ atTop: true, atBottom: true });
  });
});

describe("olderOnTop", () => {
  const open = { cursor: 12345, busy: false, selecting: false, gone: false };
  test("reaching the top of a scrolled transcript reads the next older page", () => {
    expect(olderOnTop({ atTop: true, atBottom: false }, open)).toBe(12345);
  });
  test("nothing loads while the reader is away from the top", () => {
    expect(olderOnTop({ atTop: false, atBottom: false }, open)).toBeNull();
    expect(olderOnTop({ atTop: false, atBottom: true }, open)).toBeNull();
  });
  test("text that fits without scrolling does not pull page after page", () => {
    expect(olderOnTop({ atTop: true, atBottom: true }, open)).toBeNull();
  });
  test("no page when nothing older is left", () => {
    expect(olderOnTop({ atTop: true, atBottom: false }, { ...open, cursor: null })).toBeNull();
  });
  test("a page already loading, a selection, or a gone session stops it", () => {
    expect(olderOnTop({ atTop: true, atBottom: false }, { ...open, busy: true })).toBeNull();
    expect(olderOnTop({ atTop: true, atBottom: false }, { ...open, selecting: true })).toBeNull();
    expect(olderOnTop({ atTop: true, atBottom: false }, { ...open, gone: true })).toBeNull();
  });
});

describe("countdownLabel", () => {
  test("seconds left as m:ss, never below zero, rounding up so 0:00 means it is over", () => {
    expect(countdownLabel(120)).toBe("2:00");
    expect(countdownLabel(61.2)).toBe("1:02");
    expect(countdownLabel(9)).toBe("0:09");
    expect(countdownLabel(0.1)).toBe("0:01");
    expect(countdownLabel(-5)).toBe("0:00");
  });
});

describe("filterProjects", () => {
  const projects = [
    { name: "em-pi", git: true, open: 0 },
    { name: "Koufu-CMS", git: true, open: 1 },
    { name: "sleepcycle", git: false, open: 0 },
  ];
  test("no query shows everything, in the given order", () => {
    expect(filterProjects(projects, "  ").map((p) => p.name)).toEqual(["em-pi", "Koufu-CMS", "sleepcycle"]);
  });
  test("it matches inside the name, ignoring case", () => {
    expect(filterProjects(projects, "KOUFU").map((p) => p.name)).toEqual(["Koufu-CMS"]);
    expect(filterProjects(projects, "cyc").map((p) => p.name)).toEqual(["sleepcycle"]);
  });
  test("every word must match", () => {
    expect(filterProjects(projects, "koufu cms").map((p) => p.name)).toEqual(["Koufu-CMS"]);
    expect(filterProjects(projects, "koufu pi")).toEqual([]);
  });
});

describe("highlightParts", () => {
  test("marks every occurrence in any case and keeps the text between", () => {
    expect(highlightParts("Needle in a needle stack", "NEEDLE")).toEqual([
      { text: "Needle", hit: true },
      { text: " in a ", hit: false },
      { text: "needle", hit: true },
      { text: " stack", hit: false },
    ]);
  });
  test("no occurrence, or no query, leaves the text whole; a regex character is just text", () => {
    expect(highlightParts("plain", "zzz")).toEqual([{ text: "plain", hit: false }]);
    expect(highlightParts("plain", " ")).toEqual([{ text: "plain", hit: false }]);
    expect(highlightParts("a.b (c)", "(c)")).toEqual([{ text: "a.b ", hit: false }, { text: "(c)", hit: true }]);
  });
});

describe("searchedPercent", () => {
  test("how far back from the end of the file the search has got", () => {
    expect(searchedPercent(250, 1000)).toBe(75);
    expect(searchedPercent(null, 1000)).toBe(100);
  });
  test("a cursor that is not a position in the file (agy's history) has no percentage", () => {
    expect(searchedPercent(2 ** 40 + 3, 1000)).toBeNull();
    expect(searchedPercent(5, 0)).toBeNull();
  });
});

test("the all-agents total adds only agents that ran and flags a missing cost", () => {
  const row = (source: "omp" | "agy" | "claude", available: boolean, requests: number, cost: number | null, tokens: number) => ({ source, available, requests, cost, tokens, asOf: null });
  expect(sumTotals([row("omp", true, 10, 5.5, 1000), row("claude", true, 4, 2, 500), row("agy", true, 3, null, 200)])).toEqual({ requests: 17, cost: 7.5, tokens: 1700, costMissing: true });
  expect(sumTotals([row("omp", true, 10, 5, 1000), row("agy", false, 0, null, 0)])).toEqual({ requests: 10, cost: 5, tokens: 1000, costMissing: false });
});

test("the one-line totals say what ran, mark a sum that leaves an agent's cost out, and say so when nothing ran", () => {
  const row = (source: "omp" | "agy" | "claude", requests: number, cost: number | null, tokens: number) => ({ source, available: true, requests, cost, tokens, asOf: null });
  expect(totalsSummary([row("omp", 948, 31.83, 134_000_000), row("agy", 0, null, 0)])).toBe("948 requests · $31.83 · 134M tokens");
  expect(totalsSummary([row("omp", 10, 5, 1000), row("agy", 3, null, 200)])).toBe("13 requests · $5.00* · 1.2K tokens");
  expect(totalsSummary([row("omp", 1, 0.5, 900)])).toBe("1 request · $0.500 · 900 tokens");
  expect(totalsSummary([row("omp", 0, 0, 0), row("agy", 0, null, 0)])).toBe("no requests yet");
});

test("a pinned tool result is listed under its tool's name", () => {
  expect(pinSnippet({ kind: "result", tool: "bash", text: "ok 3 tests" })).toBe("bash: ok 3 tests");
  expect(pinSnippet({ kind: "tool", text: "bash: ls" })).toBe("bash: ls");
  expect(pinWho("result")).toBe("Tool result");
  expect(pinWho("user")).toBe("You");
});

test("a ranked row shows the token total beside the output tokens, and only the output when tokens are the headline", () => {
  const r = { requests: 1200, input: 1_000_000, output: 250_000, cacheRead: 8_000_000, cacheWrite: 500_000 };
  expect(rankSub(r, true)).toBe("1.2K requests · 9.8M tokens · 250K output");
  expect(rankSub(r, false)).toBe("1.2K requests · 250K output");
});

test("the reader's text size moves the font by whole px and stays between readable limits", () => {
  expect(bumpFont(8, 0)).toBe(8);
  expect(bumpFont(8.5, 4)).toBe(12.5);
  expect(bumpFont(12, -1)).toBe(11);
  expect(bumpFont(8, -50)).toBe(6); // below -2 is ignored, and 6 px is the floor
  expect(bumpFont(12, 50)).toBe(24); // above +12 is ignored, and 24 px is the ceiling
});

describe("filterTasks", () => {
  const t = (project: string, id: string, description: string, status = "todo"): Task => ({ project, task_id: id, feature_slug: "feat-x", description, status, phase: null });
  const tasks = [t("em", "EM-1", "Fix the Login page"), t("koufu", "KOU-2", "Add refund report", "done"), t("koufu", "KOU-3", "Login rate limit")];
  test("every word must match, in any order and case, across project, id, description and status", () => {
    expect(filterTasks(tasks, "login").map((x) => x.task_id)).toEqual(["EM-1", "KOU-3"]);
    expect(filterTasks(tasks, "KOUFU login").map((x) => x.task_id)).toEqual(["KOU-3"]);
    expect(filterTasks(tasks, "refund done").map((x) => x.task_id)).toEqual(["KOU-2"]);
    expect(filterTasks(tasks, "kou-2").length).toBe(1);
    expect(filterTasks(tasks, "login refund")).toEqual([]);
  });
  test("a blank query keeps everything", () => {
    expect(filterTasks(tasks, "   ")).toBe(tasks);
  });
});

describe("sending a task to an agent", () => {
  test("the prompt names the project and id and flattens the description to one line", () => {
    expect(taskPrompt({ project: "em", task_id: "EM-1", feature_slug: "f", description: "Fix  the\n login\tpage ", status: "todo", phase: null }, "em")).toBe("Work on the em task EM-1: Fix the login page");
  });
  test("targets are agent panes only, the task's project first, then idle before working before needs-you", () => {
    const panes = [
      pane({ paneId: "%1", cwd: "/h/other", status: "idle" }),
      pane({ paneId: "%2", cwd: "/h/em", status: "attention" }),
      pane({ paneId: "%3", cwd: "/h/em", status: "idle" }),
      pane({ paneId: "%4", cwd: "/h/em", agent: null, command: "zsh" }),
      pane({ paneId: "%5", cwd: "/h/other", status: "working" }),
    ];
    expect(agentTargets(panes, "em").map((p) => p.paneId)).toEqual(["%3", "%2", "%1", "%5"]);
    expect(panes.map((p) => p.paneId)).toEqual(["%1", "%2", "%3", "%4", "%5"]); // the caller's list is not reordered
  });
});

describe("quietMiss", () => {
  const down = Object.assign(new Error(badReply(502)), { blip: true });
  test("the first miss of an unreachable server on a view that has data stays off the screen, the second does not", () => {
    expect(quietMiss(down, 1, true)).toBe(true);
    expect(quietMiss(new TypeError("Failed to fetch"), 1, true)).toBe(true);
    expect(quietMiss(down, 2, true)).toBe(false);
  });

  test("a view with nothing yet, or an error the server really sent, always shows it", () => {
    expect(quietMiss(down, 1, false)).toBe(false);
    expect(quietMiss(new Error("Request failed"), 1, true)).toBe(false);
    expect(quietMiss(Object.assign(new Error(badReply(500)), { blip: false }), 1, true)).toBe(false);
  });
});

describe("badReply", () => {
  test("names the cause instead of a JSON parse error", () => {
    expect(badReply(0)).toBe("The dashboard can't be reached. Check the connection and try again.");
    expect(badReply(502)).toContain("can't be reached (502)");
    expect(badReply(504)).toContain("(504)");
    expect(badReply(401)).toContain("Signed out");
    expect(badReply(200)).toContain("Reload the app");
    expect(badReply(500)).toBe("The server sent an unexpected reply (500).");
  });
});

describe("pcPanelNote", () => {
  test("a page answer shows the panel; a refusal says why in the server's own words", () => {
    expect(pcPanelNote(200, null)).toBeNull(); // the sidecar answered with its page
    expect(pcPanelNote(302, null)).toBeNull(); // a redirect the browser followed to a page
    expect(pcPanelNote(502, "The PC sidecar is not running. Start pcnode and try again.")).toBe("The PC sidecar is not running. Start pcnode and try again.");
    expect(pcPanelNote(403, "No access token configured; write actions are disabled.")).toBe("No access token configured; write actions are disabled.");
  });
  test("a probe that never reached the dashboard is the connection, not pcnode", () => {
    expect(pcPanelNote(null, null)).toBe("The dashboard can't be reached. Check the connection and try again.");
  });
  test("a refusal with no readable reason falls back to generic words", () => {
    expect(pcPanelNote(500, null)).toContain("isn't answering (500)");
    expect(pcPanelNote(500, null)).toContain("Start pcnode");
    expect(pcPanelNote(401, "unauthorized")).toContain("Signed out"); // the raw word is not what to do about it
  });
});

describe("panelHealthAnswer", () => {
  test("an answering sidecar keeps the frame; a refusal sends the page check to say why", () => {
    expect(panelHealthAnswer(200)).toBe("ok"); // the sidecar answers "ok"
    expect(panelHealthAnswer(302)).toBe("ok"); // a redirect the browser followed to a page
    expect(panelHealthAnswer(502)).toBe("ask"); // the proxy could not reach the sidecar
    expect(panelHealthAnswer(401)).toBe("ask"); // signed out: the page check carries those words
    expect(panelHealthAnswer(null)).toBe("ask"); // the dashboard itself did not answer
  });
  test("an older pcnode without a health route makes the page check the heartbeat", () => {
    expect(panelHealthAnswer(404)).toBe("none");
    expect(panelHealthAnswer(405)).toBe("none");
    expect(panelHealthAnswer(501)).toBe("none");
  });
});

describe("panelRetryHint", () => {
  const at = (nextAsk: number, now: number, asking = false) => panelRetryHint({ asking, nextAsk, now });
  test("an ask in flight reads as work, not a dead button, and takes no tap", () => {
    const busy = at(50_000, 46_000, true);
    expect(busy.label).toBe("Checking…");
    expect(busy.busy).toBe(true); // the button is disabled until the ask answers
    expect(busy.hint).toBeNull(); // no countdown while the check itself is running
  });
  test("between asks the notice names when the panel re-checks by itself", () => {
    expect(at(50_000, 45_800).hint).toBe("Re-checking in 5s — it comes back by itself."); // a whole second rounds up
    expect(at(50_000, 46_000).hint).toBe("Re-checking in 4s — it comes back by itself.");
    expect(at(50_000, 49_100).hint).toBe("Re-checking in 1s — it comes back by itself.");
  });
  test("a next ask that is due reads as any second, never a negative count", () => {
    expect(at(50_000, 50_000).hint).toBe("Re-checking any second — it comes back by itself.");
    expect(at(50_000, 53_000).hint).toBe("Re-checking any second — it comes back by itself."); // a throttled tick that ran late
  });
  test("the button stays Retry while the panel waits", () => {
    const idle = at(50_000, 46_000);
    expect(idle.label).toBe("Retry");
    expect(idle.busy).toBe(false);
  });
});

describe("panelReloadHint", () => {
  const at = (startedAt: number, now: number) => panelReloadHint({ startedAt, now });
  test("a Reload tap holds the button until the frame reports, and takes no further tap", () => {
    const busy = at(46_000, 46_100);
    expect(busy.label).toBe("Reloading…");
    expect(busy.busy).toBe(true); // the button is disabled while the reload stands
  });
  test("an idle button reads Reload and takes the tap", () => {
    const idle = at(0, 46_000);
    expect(idle.label).toBe("Reload");
    expect(idle.busy).toBe(false);
  });
  test("a reload whose frame never reports lets go when its window passes", () => {
    expect(at(40_000, 40_000 + PANEL_RELOAD_SETTLE_MS - 1).busy).toBe(true);
    const settled = at(40_000, 40_000 + PANEL_RELOAD_SETTLE_MS);
    expect(settled.busy).toBe(false); // the boundary releases, never a stuck button
    expect(settled.label).toBe("Reload");
  });
});

describe("piAutoRefreshDue", () => {
  const open = { auto: true, up: true, visible: true, now: 1_000_000, lastTouch: 0, lastChange: 0 };
  test("a page that sits still is re-read once its minute is up", () => {
    expect(piAutoRefreshDue({ ...open, lastChange: open.now - PI_AUTO_MS })).toBe(true);
    expect(piAutoRefreshDue({ ...open, lastChange: open.now - PI_AUTO_MS + 1 })).toBe(false);
  });
  test("a page refreshing itself is left alone", () => {
    expect(piAutoRefreshDue({ ...open, lastChange: open.now - 5_000 })).toBe(false);
  });
  test("a reader using the frame holds the re-read back, then it resumes", () => {
    expect(piAutoRefreshDue({ ...open, lastTouch: open.now - PI_TOUCH_HOLD_MS + 1 })).toBe(false);
    expect(piAutoRefreshDue({ ...open, lastTouch: open.now - PI_TOUCH_HOLD_MS })).toBe(true);
  });
  test("off, down or in the background never re-reads", () => {
    expect(piAutoRefreshDue({ ...open, auto: false })).toBe(false);
    expect(piAutoRefreshDue({ ...open, up: false })).toBe(false);
    expect(piAutoRefreshDue({ ...open, visible: false })).toBe(false);
  });
});

describe("piAutoLabel", () => {
  test("the chip's words name the state it stands in", () => {
    expect(piAutoLabel(true)).toBe("Auto on");
    expect(piAutoLabel(false)).toBe("Auto off");
    expect(piAutoLabel(true)).not.toBe(piAutoLabel(false)); // one tap must change what the chip says, not only its fill
  });
});

describe("openFailNote", () => {
  test("tmux's refusal reads in plain words, other refusals pass through", () => {
    expect(openFailNote("tmux could not open it: no server running on /tmp/tmux-1000/default")).toBe("The workstation's terminal would not open a window. Try again in a moment, or open the project at the computer.");
    expect(openFailNote("No such project folder.")).toBe("No such project folder.");
  });
});

describe("mayStillRun", () => {
  test("a proxy timeout or no answer at all may still be running, an error the server really sent is not", () => {
    expect(mayStillRun(Object.assign(new Error(badReply(502)), { blip: true }))).toBe(true);
    expect(mayStillRun(Object.assign(new Error(badReply(504)), { blip: true }))).toBe(true);
    expect(mayStillRun(new TypeError("Failed to fetch"))).toBe(true);
    expect(mayStillRun(new Error("No such project folder."))).toBe(false);
    expect(mayStillRun(Object.assign(new Error(badReply(500)), { blip: false }))).toBe(false);
  });
});

describe("openBlipNote", () => {
  test("says what the re-check found: it opened, it did not, or nothing could be concluded", () => {
    expect(openBlipNote(true)).toBe("It opened on the workstation — it is in Panes now.");
    expect(openBlipNote(false)).toBe("It did not open. Try again.");
    expect(openBlipNote(null)).toBe("The dashboard can't be reached. Try again in a moment.");
  });
});

describe("openRan", () => {
  const nowait = async () => {};
  const listOf = (open: number) => async () => ({ projects: [{ name: "demo", open }] });

  test("the open count going up means the window opened even though the reply never arrived", async () => {
    let reads = 0;
    const opened = await openRan("demo", 1, async () => {
      reads++;
      return { projects: [{ name: "demo", open: reads > 2 ? 2 : 1 }] };
    }, nowait, 4, 1);
    expect(opened).toBe(true);
    expect(reads).toBe(3); // stops as soon as the count moves, not after every try
  });

  test("a reachable server whose count never moves means it did not open", async () => {
    expect(await openRan("demo", 1, listOf(1), nowait, 3, 1)).toBe(false);
  });

  test("every try missing means nothing can be concluded", async () => {
    expect(await openRan("demo", 1, async () => {
      throw Object.assign(new Error(badReply(502)), { blip: true });
    }, nowait, 3, 1)).toBeNull();
  });

  test("a miss then a reachable answer still concludes from the count", async () => {
    let reads = 0;
    const opened = await openRan("demo", 0, async () => {
      reads++;
      if (reads === 1) throw new TypeError("Failed to fetch");
      return { projects: [{ name: "demo", open: 0 }] };
    }, nowait, 3, 1);
    expect(opened).toBe(false);
  });
});

describe("task detail", () => {
  const base = { task_id: "A-1", feature_slug: "f", phase: null, file_path: null, status: "todo", notes: null, time_spent_mins: null, human_time_mins: null, total_tokens: null, tokens_estimated: false, implementer: null, lane: null, updated_at: null };
  test("only what the board has is shown, with estimates marked and the file's backticks dropped", () => {
    expect(taskFacts(base)).toEqual([]);
    expect(taskFacts({ ...base, phase: "Setup", file_path: "`src/app.ts`", time_spent_mins: 8, human_time_mins: 60, total_tokens: 10000, tokens_estimated: true, implementer: "claude · sonnet", updated_at: "2026-10-23T08:18:55Z" })).toEqual([
      ["Phase", "Setup"], ["File", "src/app.ts"], ["Spent", "8m (1h 0m by hand)"], ["Tokens", "10K (estimate)"], ["Done by", "claude · sonnet"], ["Updated", "2026-10-23 08:18"],
    ]);
    expect(taskFacts({ ...base, human_time_mins: 90 })).toEqual([["Spent", "1h 30m by hand"]]);
  });
});

describe("attachFailure", () => {
  test("names the file and the reason, whatever was thrown", () => {
    const file = { name: "IMG_1.heic", type: "image/heic", size: 2048 };
    expect(attachFailure(new Error("Only PNG, JPEG, GIF or WebP images."), file)).toBe("Could not attach IMG_1.heic (image/heic, 2048 bytes): Only PNG, JPEG, GIF or WebP images.");
    expect(attachFailure(undefined, {})).toBe("Could not attach picture (unknown type, 0 bytes): unknown error");
    expect(attachFailure("offline", file)).toContain(": offline");
  });
});

import { clipRules, colsFor } from "../web/src/logic.ts";
describe("rules on a narrow screen", () => {
  const rule = "\u2500".repeat(100);
  test("a rule wider than the screen is cut to it, colour codes kept, other rows untouched", () => {
    const out = clipRules(`hello ${rule}\n\x1b[33m${rule}\x1b[0m\n  ${rule}\nok`, 40).split("\n");
    expect(out[0]).toBe(`hello ${rule}`);
    expect(out[1]).toBe(`\x1b[33m${"\u2500".repeat(40)}\x1b[0m`);
    expect(out[2]).toBe(`  ${"\u2500".repeat(38)}`);
    expect(out[3]).toBe("ok");
  });
  test("a rule that fits, a dashed line of text and a tiny screen are left alone", () => {
    const fits = "\u2500".repeat(30);
    expect(clipRules(fits, 40)).toBe(fits);
    expect(clipRules("-".repeat(100), 40)).toBe("-".repeat(100));
    expect(clipRules(rule, 5)).toBe(rule);
  });
  test("columns that fit a width", () => {
    expect(colsFor(360, 12)).toBe(50);
    expect(colsFor(0, 12)).toBe(0);
  });
});

describe("canApprove", () => {
  test("the phone offers approval for exactly the agents the server can answer for", () => {
    for (const agent of ["omp", "claude", "agy", "gemini", "opencode", "codex", null]) expect(canApprove(agent)).toBe(APPROVAL_AGENTS.has(agent ?? ""));
  });
});

describe("panesPollMs", () => {
  test("every 5 s where the pane list is on screen, a slow poll behind every other screen", () => {
    expect(["panes", "share"].map(panesPollMs)).toEqual([5000, 5000]);
    expect(["pane", "terminal", "git", "session", "tasks", "stats", "inbox"].every((r) => panesPollMs(r) >= 15_000)).toBe(true);
  });
});

describe("otherWaitingNotice", () => {
  test("nothing when only this pane or shells wait, one other opens that pane, several open the list", () => {
    const here = pane({ paneId: "%1", status: "attention", cwd: "/u/Develop/em" });
    const shell = pane({ paneId: "%2", agent: null, status: "attention", cwd: "/u/Develop/sh" });
    expect(otherWaitingNotice(null, "%1")).toBeNull();
    expect(otherWaitingNotice([here, shell], "%1")).toBeNull();
    const one = pane({ paneId: "%3", status: "attention", cwd: "/u/Develop/koufu-v1", name: "tests" });
    expect(otherWaitingNotice([here, one, shell], "%1")).toEqual({ label: "tests needs you", href: "#/pane/%253" });
    const two = pane({ paneId: "%4", status: "attention", cwd: "/u/Develop/web" });
    expect(otherWaitingNotice([here, one, two], "%1")).toEqual({ label: "2 other panes need you", href: "#/panes" });
  });
});

describe("filterPins", () => {
  test("every word matches across project, session title, kind label and snippet", () => {
    const pins = [
      { id: "1", session: "s1", at: 0, kind: "assistant" as const, snippet: "Fixed quota refresh", ts: "t", pinnedAt: 2, project: "em-pi", title: "Mobile fixes" },
      { id: "2", session: "s2", at: 1, kind: "result" as const, snippet: "npm test passed", ts: "t", pinnedAt: 1, project: "koufu-v1", title: "Auth bug" },
    ];
    expect(filterPins(pins, "").map((p) => p.id)).toEqual(["1", "2"]);
    expect(filterPins(pins, "EM-PI quota").map((p) => p.id)).toEqual(["1"]);
    expect(filterPins(pins, "tool result auth").map((p) => p.id)).toEqual(["2"]);
    expect(filterPins(pins, "", "em-pi").map((p) => p.id)).toEqual(["1"]);
    expect(filterPins(pins, "quota", "koufu-v1")).toEqual([]);
    expect(pinProjects([...pins, { id: "3", session: "s3", at: 2, kind: "user" as const, snippet: "hi", ts: "t", pinnedAt: 3, project: "em-pi" }])).toEqual([
      { name: "em-pi", count: 2 },
      { name: "koufu-v1", count: 1 },
    ]);
    expect(filterPins(pins, "nope")).toEqual([]);
  });
});

describe("validChoice", () => {
  test("keeps a stored choice only while it remains one of the allowed options", () => {
    const allowed = ["todo", "in-progress", "done"] as const;
    expect(validChoice("in-progress", allowed, "todo")).toBe("in-progress");
    expect(validChoice("removed", allowed, "todo")).toBe("todo");
    expect(validChoice(null, allowed, "todo")).toBe("todo");
  });
});

test("totalsNote always says tokens include cached ones and adds the cost footnote only when a figure is missing", () => {
  expect(totalsNote(false)).toBe("Tokens include cached ones.");
  expect(totalsNote(true)).toBe("Tokens include cached ones. * leaves out agents with no cost figure (agy is quota-based).");
});

test("paneGone is true only for the server's closed-pane error, not for a failed refresh", () => {
  expect(paneGone("Pane no longer exists.")).toBe(true);
  expect(paneGone("The dashboard can't be reached. Check the connection and try again.")).toBe(false);
  expect(paneGone(null)).toBe(false);
});

test("badPaneId is true only for the server's rejected-address error, not for a closed pane or a blip", () => {
  expect(badPaneId("Bad pane id.")).toBe(true);
  expect(badPaneId("Pane no longer exists.")).toBe(false);
  expect(badPaneId("The server sent an unexpected reply (500).")).toBe(false);
  expect(badPaneId(null)).toBe(false);
});

test("rexPane hides the terminal for rex panes only, whose blocks the server cannot attach to", () => {
  expect(rexPane("rx:01a273")).toBe(true); // rex block ids arrive as rx:<short> (rex.ts)
  expect(rexPane("%7")).toBe(false);
  expect(rexPane("%251")).toBe(false);
});

test("parseHash survives a flattened link's invalid escape instead of throwing", () => {
  expect(parseHash("#/pane/%99")).toEqual({ name: "pane", id: "%99" }); // kept raw: the pane view reports it
  expect(parseHash("#/pane/%250")).toEqual({ name: "pane", id: "%0" }); // a real link still decodes
  expect(parseHash("#/session/s/42/%99")).toEqual({ name: "session", id: "s", jump: { at: 42, hit: "%99" } });
});

test("sessionGone is true only for a read the server answered with 404, not for a blip or a failed request", () => {
  expect(sessionGone(Object.assign(new Error("Session not found."), { status: 404 }))).toBe(true);
  expect(sessionGone(Object.assign(new Error("bad gateway"), { status: 502 }))).toBe(false);
  expect(sessionGone(new Error("The dashboard can't be reached. Check the connection and try again."))).toBe(false);
  expect(sessionGone(undefined)).toBe(false);
});

describe("fenceLang", () => {
  test("a mermaid fence names the picture and keeps its body", () => {
    expect(fenceLang("mermaid\ngraph TD\n  A --> B")).toEqual({ lang: "mermaid", code: "graph TD\n  A --> B" });
  });
  test("case and extra info-string words do not hide the language", () => {
    expect(fenceLang("Mermaid title\nx").lang).toBe("mermaid");
    expect(fenceLang("ts\nlet a = 1").lang).toBe("ts");
  });
  test("a fence line with no body yet reads as empty code, not a crash", () => {
    expect(fenceLang("mermaid")).toEqual({ lang: "mermaid", code: "" });
    expect(fenceLang("\ncode only").lang).toBe("");
  });
});

describe("openHint", () => {
  test("names where a tap opens, and says nothing until the host answers", () => {
    expect(openHint("rex")).toBe("Opens in rex");
    expect(openHint("tmux")).toBe("Opens in tmux");
    expect(openHint("pty")).toBe("Opens in this app");
    expect(openHint(undefined)).toBeNull();
  });
});

describe("isCollapsibleReply", () => {
  test("short single-line replies stay uncollapsible, while multiline or long replies can collapse", () => {
    expect(isCollapsibleReply(null)).toBe(false);
    expect(isCollapsibleReply("")).toBe(false);
    expect(isCollapsibleReply("Tests pass.")).toBe(false);
    expect(isCollapsibleReply("line 1\nline 2")).toBe(true);
    expect(isCollapsibleReply("x".repeat(111))).toBe(true);
  });
});
