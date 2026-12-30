import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleUsage } from "../usage-routes.ts";
import { UsageLog, cleanEvents } from "../usage.ts";
import { LabelEcho, Outage, RageTaps, apiLabel, errorLabel, isFieldTap, screenName, tapLabel, usageRowSub, worthReporting } from "../web/src/usageLogic.ts";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const file = () => join(mkdtempSync(join(tmpdir(), "usage-")), "usage.jsonl");

describe("cleanEvents", () => {
  test("keeps well formed events and drops the rest", () => {
    const got = cleanEvents([{ k: "tap", l: "  Send   it " }, { k: "nope", l: "x" }, { k: "tap", l: "  " }, null, { k: "dwell", l: "panes" }, { k: "dwell", l: "panes", ms: 4000 }], NOW);
    expect(got.map((e) => [e.k, e.l, e.ms])).toEqual([["tap", "Send it", undefined], ["dwell", "panes", 4000]]);
  });

  test("a clock far off is replaced by the arrival time, an offline backlog keeps its own", () => {
    const got = cleanEvents([{ k: "tap", l: "a", t: NOW + DAY }, { k: "tap", l: "b", t: NOW - 3600_000 }, { k: "tap", l: "c", t: NOW - 30 * DAY }], NOW);
    expect(got.map((e) => e.t)).toEqual([NOW, NOW - 3600_000, NOW]);
  });

  test("caps a batch and a label", () => {
    expect(cleanEvents(Array.from({ length: 80 }, () => ({ k: "tap", l: "x".repeat(500) })), NOW)).toHaveLength(50);
    expect(cleanEvents([{ k: "tap", l: "x".repeat(500) }], NOW)[0]!.l).toHaveLength(80);
  });
});

describe("UsageLog", () => {
  test("ranks by count, adds up screen time, and leaves out what is older than the window", () => {
    const log = new UsageLog(file(), () => NOW);
    log.append(cleanEvents([
      { k: "view", l: "inbox", t: NOW - 1000 }, { k: "view", l: "inbox", t: NOW - 500 }, { k: "view", l: "stats", t: NOW - 400 },
      { k: "dwell", l: "inbox", ms: 30_000, t: NOW - 300 }, { k: "dwell", l: "inbox", ms: 15_000, t: NOW - 200 },
      { k: "tap", l: "Approve", t: NOW - 100 }, { k: "tap", l: "Approve", t: NOW - 90 }, { k: "tap", l: "Old", t: NOW - 3 * DAY },
    ], NOW));
    const s = log.summary(1);
    expect(s.views).toEqual([{ label: "inbox", count: 2, last: NOW - 500, seconds: 45, quick: 0, bounced: 0 }, { label: "stats", count: 1, last: NOW - 400, seconds: 0, quick: 0, bounced: 0 }]);
    expect(s.taps).toEqual([{ label: "Approve", count: 2, last: NOW - 90 }]);
    expect(log.summary(7).taps.map((t) => t.label)).toEqual(["Approve", "Old"]);
  });

  test("a problem's last time is its newest event, wherever the log put it", () => {
    const f = file();
    writeFileSync(f, [{ t: NOW - 3 * DAY, k: "apifail", l: "GET /x 404" }, { t: NOW - 2 * DAY, k: "apifail", l: "GET /x 404" }, { t: NOW - 5 * DAY, k: "apifail", l: "GET /x 404" }].map((e) => JSON.stringify(e)).join("\n") + "\n");
    expect(new UsageLog(f, () => NOW).summary(7).apifail).toEqual([{ label: "GET /x 404", count: 3, last: NOW - 2 * DAY }]);
  });

  test("past the size limit the log rolls over and the summary still reads both files", () => {
    const f = file();
    writeFileSync(f, JSON.stringify({ t: NOW - 10, k: "tap", l: "before" }) + "\n" + " ".repeat(2_100_000));
    const log = new UsageLog(f, () => NOW);
    log.append([{ t: NOW, k: "tap", l: "after" }]);
    expect(readFileSync(f, "utf8").trim().split("\n")).toHaveLength(1);
    expect(log.summary(1).taps.map((t) => t.label).sort()).toEqual(["after", "before"]);
  });

  test("a half-written line does not hide the rest", () => {
    const f = file();
    writeFileSync(f, JSON.stringify({ t: NOW, k: "tap", l: "ok" }) + '\n{"t":1,"k":"ta');
    expect(new UsageLog(f, () => NOW).summary(1).taps).toEqual([{ label: "ok", count: 1, last: NOW }]);
  });

  test("recording off writes nothing", () => {
    const f = file();
    expect(new UsageLog(f, () => NOW, false).append([{ t: NOW, k: "tap", l: "x" }])).toBe(0);
    expect(() => readFileSync(f)).toThrow();
  });
});

describe("/api/usage", () => {
  const post = (body: string, headers: Record<string, string> = { authorization: "Bearer tok" }) => new Request("http://x/api/usage", { method: "POST", body, headers });
  const url = new URL("http://x/api/usage");

  test("needs the token to report or read", async () => {
    const log = new UsageLog(file(), () => NOW);
    expect((await handleUsage(post("{}", {}), url, "tok", log))!.status).toBe(401);
    expect((await handleUsage(new Request(url.href), url, "tok", log))!.status).toBe(401);
    expect((await handleUsage(post("{}"), url, null, log))!.status).toBe(403);
  });

  test("saves what is valid and reports it back in the summary", async () => {
    const log = new UsageLog(file(), Date.now);
    const res = await handleUsage(post(JSON.stringify({ events: [{ k: "tap", l: "Approve" }, { k: "x", l: "bad" }] })), url, "tok", log);
    expect(await res!.json()).toEqual({ ok: true, saved: 1 });
    const got = (await (await handleUsage(new Request("http://x/api/usage?days=3", { headers: { authorization: "Bearer tok" } }), new URL("http://x/api/usage?days=3"), "tok", log))!.json()) as { summary: { days: number; taps: unknown[] } };
    expect(got.summary.days).toBe(3);
    expect(got.summary.taps).toEqual([{ label: "Approve", count: 1, last: expect.any(Number) }]);
  });

  test("refuses a body that is not events, and one too large", async () => {
    const log = new UsageLog(file(), () => NOW);
    expect((await handleUsage(post("nope"), url, "tok", log))!.status).toBe(400);
    expect((await handleUsage(post(JSON.stringify({ events: "x" })), url, "tok", log))!.status).toBe(400);
    expect((await handleUsage(post(" ".repeat(40_000)), url, "tok", log))!.status).toBe(413);
  });
});

describe("a ranked row's second line", () => {
  const mins = (s: number): string => `${s} s`;
  test("says how long ago it last happened, after any screen time", () => {
    expect(usageRowSub({ last: NOW - 2 * DAY }, "", mins, NOW)).toBe("last 2d ago");
    expect(usageRowSub({ last: NOW - 10, seconds: 45 }, "open", mins, NOW)).toBe("45 s open · last just now");
  });
  test("counts the visits that ended within 3 s, and says nothing when there were none", () => {
    expect(usageRowSub({ last: NOW - 10, seconds: 45, quick: 4 }, "open", mins, NOW)).toBe("45 s open · 4 left within 3 s · last just now");
    expect(usageRowSub({ last: NOW - 10, seconds: 45, quick: 0 }, "open", mins, NOW)).toBe("45 s open · last just now");
  });
  test("says how many visits went straight back", () => {
    expect(usageRowSub({ last: NOW - 10, seconds: 45, quick: 4, bounced: 2 }, "open", mins, NOW)).toBe("45 s open · 4 left within 3 s · 2 went straight back · last just now");
    expect(usageRowSub({ last: NOW - 10, quick: 4, bounced: 0 }, "", mins, NOW)).toBe("4 left within 3 s · last just now");
  });
  test("a bounce is a quick visit followed by the screen it came from, not by a third screen or after a read", () => {
    const log = new UsageLog(file(), () => NOW);
    const walk = (...steps: Array<[string, number]>) => steps.flatMap(([l, ms], i) => [
      ...(i ? [{ k: "dwell", l: steps[i - 1]![0], ms: steps[i - 1]![1], t: NOW - 900 + i * 10 }] : []), { k: "view", l, t: NOW - 900 + i * 10 },
    ]);
    // panes -> pane (1 s) -> panes: pane bounced. panes -> pane (1 s) -> git: not. git -> pane (9 s) -> git: a read, not a bounce.
    log.append(cleanEvents([...walk(["panes", 5000], ["pane", 1000], ["panes", 5000], ["pane", 1000], ["git", 5000], ["pane", 9000], ["git", 100])], NOW));
    const by = Object.fromEntries(log.summary(1).views.map((v) => [v.label, v.bounced]));
    expect(by).toEqual({ panes: 0, pane: 1, git: 0 });
  });
  test("a screen's quick visits are its dwells under 3 s; 3 s itself is a read", () => {
    const log = new UsageLog(file(), () => NOW);
    log.append(cleanEvents([
      { k: "view", l: "pi", t: NOW - 900 }, { k: "dwell", l: "pi", ms: 2999, t: NOW - 800 }, { k: "dwell", l: "pi", ms: 3000, t: NOW - 700 },
      { k: "dwell", l: "pi", ms: 800, t: NOW - 600 }, { k: "dwell", l: "other", ms: 100, t: NOW - 500 },
    ], NOW));
    expect(log.summary(1).views).toEqual([{ label: "pi", count: 1, last: NOW - 900, seconds: 7, quick: 2, bounced: 0 }]);
  });
});

describe("what the page names", () => {
  const base = { tag: "button", aria: null, title: null, track: null, text: "", cls: "" };

  test("a button is named by its own label, then short text, never a long title", () => {
    expect(tapLabel({ ...base, aria: "Send to agent", text: "↑" })).toBe("Send to agent");
    expect(tapLabel({ ...base, text: " Approve  " })).toBe("Approve");
    expect(tapLabel({ ...base, text: "Fix the login bug in the koufu backend now", cls: "row" })).toBe("button.row");
    expect(tapLabel({ ...base, tag: "a" })).toBe("a");
    expect(tapLabel({ ...base, tag: "label", cls: "field", control: "Reading speed", text: "Speed Normal" })).toBe("Reading speed");
    expect(tapLabel({ ...base, tag: "label", cls: "field", control: "Reading speed", track: "Model field" })).toBe("Model field");
    expect(tapLabel({ ...base, tag: "a", text: "+ Project", cls: "chip-btn" })).toBe("+ Project");
  });

  test("data in a label never reaches the log: a message, a file name, a pane name or a counter", () => {
    expect(tapLabel({ ...base, aria: "Send the suggested message: yes comment on PKF-376 and move" })).toBe("Send the suggested message");
    expect(tapLabel({ ...base, aria: "Only commits that changed mobile/README.md" })).toBe("Only commits that changed");
    expect(tapLabel({ ...base, aria: "Open .gitignore", cls: "git-path" })).toBe("Open");
    expect(tapLabel({ ...base, text: "mobile/README.md", cls: "git-path" })).toBe("button.git-path");
    expect(tapLabel({ ...base, text: "omp · 83", cls: "card-link", tag: "a" })).toBe("a.card-link");
    expect(tapLabel({ ...base, text: "11 sub-agents", cls: "row" })).toBe("button.row");
    expect(tapLabel({ ...base, text: "Pause 1 day" })).toBe("Pause 1 day");
    expect(tapLabel({ ...base, text: "Run it?" })).toBe("Run it?");
    expect(tapLabel({ ...base, text: "Sending…" })).toBe("Sending…");
    expect(tapLabel({ ...base, text: "Why? what?", cls: "row" })).toBe("button.row");
    expect(tapLabel({ ...base, track: "Approve: done" })).toBe("Approve: done");
  });

  test("a fixed name wins over a label or title that carries a project, routine or pane name", () => {
    expect(tapLabel({ ...base, track: "Open project and start omp", aria: "Open koufu-v1 and start omp", text: "omp" })).toBe("Open project and start omp");
    expect(tapLabel({ ...base, track: "Show a routine's sessions", title: "Show em-pi-features sessions", cls: "agent-totals-row" })).toBe("Show a routine's sessions");
    // File paths, commit subjects and an agent's answer options are data: they must never become the label.
    expect(tapLabel({ ...base, track: "Open a doc", text: "docs/input/secret-plan.md", cls: "doc-row" })).toBe("Open a doc");
    expect(tapLabel({ ...base, track: "Open a commit", text: "fix koufu payroll export", cls: "git-commit-head" })).toBe("Open a commit");
    expect(tapLabel({ ...base, track: "Answer option", tag: "label", text: "Drop the customers table", cls: "ask-opt" })).toBe("Answer option");
    expect(tapLabel({ ...base, track: "Open a project", text: "koufu-v1 recent · git", cls: "grow project-open" })).toBe("Open a project");
    // A button led by an arrow or ending in a count, or a document's own heading, is not plain words: unnamed it is only "button".
    expect(tapLabel({ ...base, text: "‹ Files" })).toBe("button");
    expect(tapLabel({ ...base, text: "Pull ↓2" })).toBe("button");
    expect(tapLabel({ ...base, track: "Pull", text: "Pull ↓2" })).toBe("Pull");
    expect(tapLabel({ ...base, track: "Jump to a heading", text: "Payroll export notes" })).toBe("Jump to a heading");
  });

  test("screens and requests are named without ids", () => {
    expect(screenName("#/pane/%251")).toBe("pane");
    expect(screenName("")).toBe("panes");
    expect(apiLabel("get", "/api/panes/%251/screen?lines=60", 500)).toBe("GET /api/panes/:id/screen 500");
    expect(apiLabel("post", "/api/routines/run", 400)).toBe("POST /api/routines/run 400");
  });

  test("only failures that say something are reported", () => {
    expect([200, 401, 404, 500].map((s) => worthReporting(s, "/api/panes"))).toEqual([false, false, true, true]);
    expect(worthReporting(500, "/api/usage")).toBe(false);
  });

  test("a busy agent's 409 and a pane with no session's 404 are answers the page handles, not failures", () => {
    expect(worthReporting(409, "/api/panes/%251/detect-account", "POST")).toBe(false);
    expect(worthReporting(409, "/api/panes/%251/compact", "POST")).toBe(false);
    expect(worthReporting(409, "/api/panes/%251/pin-account", "POST")).toBe(false);
    expect(worthReporting(409, "/api/panes/%251/model", "POST")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/session", "GET")).toBe(false);
    expect(worthReporting(403, "/api/panes/%251/ask", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/ask", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/ask", "POST")).toBe(true);
    expect(worthReporting(410, "/api/panes/%251/ask", "POST")).toBe(false);
    expect(worthReporting(409, "/api/panes/%251/ask", "POST")).toBe(true);
    expect(worthReporting(409, "/api/panes/%251/approval", "POST")).toBe(false);
    expect(worthReporting(500, "/api/panes/%251/approval", "POST")).toBe(true);
    expect(worthReporting(403, "/api/panes/%251/account", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/account", "GET")).toBe(false);
    expect(worthReporting(404, "/api/sessions/019e12ab-4c", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/explorer/file?path=a%2Fb.md", "GET")).toBe(false);
    expect(worthReporting(500, "/api/panes/%251/explorer/file?path=a%2Fb.md", "GET")).toBe(true);
    expect(worthReporting(404, "/api/panes/%251/remove", "POST")).toBe(false);
    expect(worthReporting(500, "/api/panes/%251/remove", "POST")).toBe(true);
    expect(worthReporting(404, "/api/sessions/019e12ab-4c?limit=40&before=9", "GET")).toBe(false);
    expect(worthReporting(409, "/api/gates/routine-x%401/answer", "POST")).toBe(false);
    expect(worthReporting(400, "/api/gates/routine-x%401/answer", "POST")).toBe(true);
    expect(worthReporting(500, "/api/sessions/019e12ab-4c", "GET")).toBe(true);
    expect(worthReporting(404, "/api/sessions/019e12ab-4c/resume", "POST")).toBe(true);
    expect(worthReporting(404, "/api/panes/%251/screen?lines=120&color=1", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/ghost", "GET")).toBe(false);
    expect(worthReporting(502, "/api/panes/%251/ghost", "GET")).toBe(true);
    expect(worthReporting(404, "/api/panes/%251/approval", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/console", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/console/badge", "GET")).toBe(false);
    expect(worthReporting(404, "/api/panes/%251/console/runs", "POST")).toBe(true);
    expect(worthReporting(502, "/api/panes/%251/console/badge", "GET")).toBe(true);
    expect(worthReporting(400, "/api/panes/%251/screen?lines=120", "GET")).toBe(true);
    expect(worthReporting(403, "/api/panes/%251/screen", "GET")).toBe(true);
    expect(worthReporting(409, "/api/routines/em-pi-features/stop", "POST")).toBe(true);
    expect(worthReporting(502, "/api/panes/%251/session", "GET")).toBe(true);
  });

  test("a restart's run of tunnel pages is one outage, and the next one after the dashboard answered is another", () => {
    const o = new Outage();
    expect([o.seen(502, true), o.seen(502, true), o.seen(504, true)]).toEqual(["Dashboard unreachable 502", null, null]);
    expect([o.seen(200, false), o.seen(503, true)]).toEqual([null, "Dashboard unreachable 503"]);
  });

  test("a 524 names the request that ran too long, and neither opens nor closes an outage", () => {
    const o = new Outage();
    const route = "GET /api/panes/:id/transcript 524";
    expect([o.seen(524, true, route), o.seen(524, true, route)]).toEqual([route, route]);
    expect(o.seen(502, true, "GET /api/panes 502")).toBe("Dashboard unreachable 502");
    expect(o.seen(524, true, route)).toBe(route);
    expect(o.seen(502, true, "GET /api/panes 502")).toBeNull();
  });

  test("the dashboard's own 502 with its words is not an outage", () => {
    const o = new Outage();
    expect(o.seen(502, false)).toBeNull();
    expect(o.seen(502, true)).toBe("Dashboard unreachable 502");
  });

  test("three hits on one control within a second is a rage tap", () => {
    const r = new RageTaps();
    expect([r.hit("a", 0), r.hit("a", 300), r.hit("a", 600)]).toEqual([false, false, true]);
    expect([r.hit("a", 700), r.hit("b", 800), r.hit("a", 900), r.hit("a", 2500), r.hit("a", 2600)]).toEqual([false, false, false, false, false]);
  });

  test("a run of one key on a keyboard row is typing, not a rage tap, and does not count towards one", () => {
    const r = new RageTaps();
    expect([r.hit("Down", 0, true), r.hit("Down", 200, true), r.hit("Down", 400, true), r.hit("Down", 600, true)]).toEqual([false, false, false, false]);
    expect([r.hit("Down", 700), r.hit("Down", 800)]).toEqual([false, false]);
  });

  test("taps on different controls that share a name are not a rage tap, three on one element are", () => {
    const [a, b, c] = [{}, {}, {}];
    const r = new RageTaps();
    expect([r.hit(a, 0), r.hit(b, 100), r.hit(c, 200), r.hit(a, 300), r.hit(b, 400)]).toEqual([false, false, false, false, false]);
    expect([r.hit(a, 3000), r.hit(a, 3100), r.hit(a, 3200)]).toEqual([false, false, true]);
  });

  test("a click in a text box or menu is not a tap, a checkbox or radio is", () => {
    expect([isFieldTap("textarea", ""), isFieldTap("select", ""), isFieldTap("input", "text"), isFieldTap("input", "")]).toEqual([true, true, true, true]);
    expect([isFieldTap("input", "checkbox"), isFieldTap("input", "radio"), isFieldTap("span", "")]).toEqual([false, false, false]);
  });

  test("a React crash keeps its number and the screen it happened on, which the 80 character cut used to drop", () => {
    const msg = "Uncaught Error: Minified React error #310; visit https://react.dev/errors/310 for the full message or use the non-minified dev environment";
    expect(errorLabel(msg, "pane")).toBe("React error #310 in pane");
    expect(errorLabel("Script error.", "panes")).toBe("Script error. in panes");
    expect(errorLabel("  ", "inbox")).toBe("script error in inbox");
    expect(errorLabel("x".repeat(200), "console")).toHaveLength(80);
    expect(errorLabel("x".repeat(200), "console").endsWith(" in console")).toBe(true);
  });

  test("the click a label forwards to its checkbox is the same tap, a later tap is not", () => {
    const label = {};
    const e = new LabelEcho();
    expect([e.isEcho(label, 1000), e.isEcho(label, 1002)]).toEqual([false, true]);
    expect([e.isEcho(label, 1500), e.isEcho({}, 1501), e.isEcho(label, 1503)]).toEqual([false, false, false]);
  });
});
