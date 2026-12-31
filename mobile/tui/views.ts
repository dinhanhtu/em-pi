// What each text screen shows, as lines. Pure: the wording, order and numbers come from the phone's own logic, so the two never disagree.

import { expiresLabel } from "../web/src/gateLogic.ts";
import { sortRuns } from "../web/src/routineLogic.ts";
import { totalsVersus } from "../web/src/statsCompare.ts";
import { agoLabel, cardContext, compact, filterPanes, filterSessions, gitLabel, money, paneTitle, projectOf, runLength, searchPanes, sortPanes, sumTotals, timeAgo, tokenSplit, totalsLabel } from "../web/src/logic.ts";
import type { AgentTotal, Entry, GateItem, OpenSession, Pane, Quota, RoutineRun, SessionRow, StatsRange } from "../web/src/types.ts";
import { activityRows } from "./activity.ts";
import { autopilotRows } from "./autopilot-note.ts";
import { cardWindow } from "./card-window.ts";
import { gateGitRows, type GateGit } from "./gate-git.ts";
import { markdownLines } from "./markdown.ts";
import { previewRows, sessionTitleRow } from "./pane-preview.ts";
import { searchHitRows } from "./search-hit.ts";
import { narrowEmpty, narrowPanes, type Narrow } from "./pane-narrow.ts";
import { inProject } from "./project-filter.ts";
import { shellHits, shellHitsNote } from "./shell-hits.ts";
import { paneSuggestion } from "./suggest.ts";
import { clip, pad, wrap } from "./term.ts";
import { fillBg, fg, PALETTE, paintRow, selectRow, t } from "./theme.ts";

export const TABS = ["panes", "inbox", "sessions", "stats", "monitor", "tasks"] as const;
export const RANGES: StatsRange[] = ["today", "7d", "30d", "all"];
export type Tab = (typeof TABS)[number];

const DOT = { attention: t.red("●"), working: t.orange("●"), idle: t.green("●") } as const;

const agentColor = (agent: string | null | undefined, label: string): string =>
  agent === "omp" ? t.purple(label) : agent === "claude" ? t.orange(label) : agent === "agy" ? t.cyan(label) : t.muted(label);

const quotaColor = (pct: number, text: string): string => (pct >= 50 ? t.green(text) : pct >= 20 ? t.orange(text) : t.red(text));

/** The panes the filter shows, in the phone's order (pinned first, then needs-you, idle, working), limited to one project's folder when `project` names it. */
export const listedPanes = (panes: Pane[], showAll = false, query = "", project: string | null = null, narrow: Narrow | null = null): Pane[] =>
  searchPanes(sortPanes(inProject(narrowPanes(filterPanes(panes, showAll), narrow), project)), query);

/** Sessions matching the search text, in the loaded order. */
export const listedSessions = (rows: SessionRow[], query = ""): SessionRow[] => filterSessions(rows, "all", query);

/** Window of lines starting at `from` (or pinned to the bottom when `from` exceeds `maxStart`). */
export function scrollSlice(all: string[], from: number, view: number): { rows: string[]; start: number; from: number } {
  const fit = Math.max(1, view);
  const maxStart = Math.max(0, all.length - fit);
  const start = Math.min(Math.max(0, from), maxStart);
  return { rows: all.slice(start, start + fit), start, from: from >= maxStart ? Number.MAX_SAFE_INTEGER : start };
}

/** First index to show so that `sel` is on screen when `rows` lines fit and each item takes `each`. */
export function windowStart(sel: number, count: number, rows: number, each: number): number {
  const fit = Math.max(1, Math.floor(rows / each));
  return Math.min(Math.max(0, sel - Math.floor(fit / 2)), Math.max(0, count - fit));
}

export function headerLines(tab: Tab, badges: Record<Tab, number>, quota: Quota | null, autopilot: string | null, w: number): string[] {
  const tabs = TABS.map((tabId, i) => {
    const label = `${i + 1} ${tabId[0]!.toUpperCase()}${tabId.slice(1)}${badges[tabId] > 0 ? ` (${badges[tabId]})` : ""}`;
    if (tabId === tab) return t.pill(label, true);
    return badges[tabId] > 0 ? t.red(` ${label} `) : t.soft(` ${label} `);
  }).join("");
  const q = (quota?.providers ?? [])
    .filter((p) => p.windows.length)
    .slice(0, 3)
    .map((p) => {
      const wins = p.windows
        .map((x) => {
          const pct = Math.round(x.remaining);
          return `${t.muted(x.key)} ${quotaColor(pct, `${pct}%`)}`;
        })
        .join(" ");
      return `${t.cyan(p.label)} ${wins}`;
    })
    .join(t.border(" │ "));
  const top = q ? `${tabs}  ${q}` : tabs;
  const sep = autopilot ? paintRow(t.orange(` ${autopilot}`), w, PALETTE.warnBg) : t.border("─".repeat(w));
  return [paintRow(top, w, PALETTE.darkTitanium), sep];
}

export function paneItems(panes: Pane[], sel: number, rows: number, w: number, showAll = false, query = "", project: string | null = null, narrow: Narrow | null = null): string[] {
  const list = listedPanes(panes, showAll, query, project, narrow);
  const hidden = shellHits(panes, showAll, query, project, narrow, list.length);
  if (hidden > 0) return [t.muted("  No matching panes."), t.muted(shellHitsNote(hidden))];
  if (!list.length) return [t.muted(query.trim() ? "  No matching panes." : narrow ? `  ${narrowEmpty(narrow)}` : showAll ? "  No tmux panes found." : "  No agent panes running.")];
  const card = (p: Pane, on: boolean): string[] => {
    const ctx = cardContext(p.context)?.text;
    const pin = p.pinnedAt !== null ? `${t.yellow("★")} ` : "";
    const statusText = p.status === "attention" ? t.red(p.status) : p.status === "working" ? t.orange(p.status) : t.green(p.status);
    const git = gitLabel(p.git);
    const facts = [
      p.name ? t.muted(projectOf(p.cwd)) : "", // a named pane's title no longer says which project it is, as on the phone's card
      agentColor(p.agent, p.agent ?? "shell"),
      statusText,
      p.watching ? t.cyan("watching") : "",
      git ? t.pink(git) : "",
      p.totals ? t.yellow(totalsLabel(p.totals)) : "",
      p.totals ? t.muted(tokenSplit(p.totals)) : "",
      ctx ? t.cyan(ctx) : "",
      p.runStart ? t.orange(`running ${runLength(p.runStart)}`) : t.muted(timeAgo(p.lastChange)),
    ]
      .filter(Boolean)
      .join(t.muted(" · "));
    const out = [selectRow(`${DOT[p.status]} ${pin}${t.bold(paneTitle(p))}  ${facts}`, on, w)];
    if (!p.name && p.sessionTitle) out.push(sessionTitleRow(p.sessionTitle, on, w));
    out.push(...autopilotRows(p, on, w));
    out.push(...activityRows(p, on, w));
    const preview = (p.lastPrompt ?? p.lastReply ?? "").replace(/\s+/g, " ").trim();
    const offer = on ? paneSuggestion(p) : null; // the agent's own next message, sent from here with `s`
    out.push(...previewRows(offer ?? preview, offer ? "s" : "", on, w));
    out.push(...searchHitRows(p, query, on, w));
    return out;
  };
  const cards = list.map((p, i) => card(p, i === sel));
  return cardWindow(cards, sel, windowStart(sel, list.length, rows, 2), rows);
}

/** Live, failed and waiting routines shown in the TUI Inbox, urgency first. */
export const liveRuns = (runs: RoutineRun[]): RoutineRun[] =>
  sortRuns(runs.filter((r) => r.status === "running" || r.status === "failed" || r.status === "waiting")).slice(0, 5);

export function inboxItems(gates: GateItem[], runs: RoutineRun[], sel: number, rows: number, w: number, spend: (routine: string) => string = () => "", strips: (g: GateItem, on: boolean) => string[] = () => []): string[] {
  const out: string[] = [];
  const live = liveRuns(runs);
  const gateRows = Math.max(1, rows - (live.length ? live.length + 2 : 0));
  if (!gates.length) out.push(t.muted("  Nothing is waiting for you."));
  const gateSel = Math.min(sel, Math.max(0, gates.length - 1));
  const cards = gates.map((g, i) => {
    const meta = `${t.pink(g.routine)} ${t.muted(`· ${agoLabel(Date.parse(g.created))}${expiresLabel(g) ? ` · ${expiresLabel(g)}` : ""}`)}`;
    return [selectRow(`${t.red("●")} ${t.bold(g.title)}  ${meta}`, i === sel, w, PALETTE.red), ...strips(g, i === sel)];
  });
  if (cards.length) out.push(...cardWindow(cards, gateSel, windowStart(gateSel, gates.length, gateRows, 1), gateRows));
  if (live.length) out.push("", `${t.accent("Routines")} ${t.border("─".repeat(Math.max(4, w - 10)))}`);
  for (let i = 0; i < live.length; i++) {
    const r = live[i]!;
    const icon = r.status === "failed" ? t.red("✗") : r.status === "running" ? t.orange("●") : t.cyan("…");
    const spent = spend(r.routine);
    const status = r.status === "failed" ? t.red(r.status) : r.status === "running" ? t.orange(r.status) : t.cyan(r.status);
    const detail = `${status}${r.error ? t.red(`: ${r.error}`) : ""}${spent ? `${t.muted(" · ")}${t.yellow(spent)}` : ""}`;
    out.push(selectRow(`${icon} ${t.fg(r.routine)} ${detail}`, gates.length + i === sel, w));
  }
  return out;
}

export function sessionItems(rows: SessionRow[], sel: number, avail: number, w: number, query = "", openBy?: ReadonlyMap<string, OpenSession>, panes: readonly Pane[] = []): string[] {
  const shown = listedSessions(rows, query);
  if (!shown.length) return [t.muted(query.trim() ? "  No matching sessions." : "  No sessions.")];
  const cards = shown.map((s, i) => {
    const open = openBy?.get(s.id);
    const badge = open ? `${fillBg(t.green(`open ${open.label}`), PALETTE.okBg)} ` : "";
    const cost = s.cost ? t.yellow(money(s.cost)) : s.tokens ? t.cyan(`${compact(s.tokens)} tok`) : "";
    const line = `${agentColor(s.agent, pad(s.agent, 6))} ${t.pink(pad(s.project, 16))} ${t.fg(pad(s.title || "(untitled)", Math.max(10, w - (open ? 64 : 54))))} ${badge}${t.muted(agoLabel(s.updated))}  ${cost}`;
    // An open session's agent is at work in its pane: the strip says what it does now. A closed one has none.
    const pane = open && panes.find((p) => p.paneId === open.paneId);
    return [selectRow(line, i === sel, w), ...(pane ? activityRows({ ...pane, subs: [] }, i === sel, w) : [])];
  });
  return cardWindow(cards, sel, windowStart(sel, shown.length, avail, 1), avail);
}

/** Requests, cost and tokens per agent for a range, as the phone's Stats screen lists them. */
export function statsItems(agents: AgentTotal[], range: StatsRange, w: number): string[] {
  const row = (name: string, req: string, cost: string, tok: string) => `${pad(name, 10)}${pad(req, 12, true)}${pad(cost, 12, true)}${pad(tok, 12, true)}`;
  const out = [
    `${t.soft("Range:")} ${RANGES.map((r) => t.pill(r, r === range)).join("")}`,
    "",
    t.cyan(row("", "Requests", "Cost", "Tokens")),
    t.border("─".repeat(Math.min(w, 48))),
  ];
  for (const a of agents) {
    const req = a.available ? compact(a.requests) : "–";
    const cost = !a.available ? "–" : a.cost === null ? "n/a" : money(a.cost);
    const tok = a.available ? compact(a.tokens) : "–";
    out.push(`${agentColor(a.source, pad(a.source, 10))}${t.soft(pad(req, 12, true))}${t.yellow(pad(cost, 12, true))}${t.cyan(pad(tok, 12, true))}`);
  }
  const all = sumTotals(agents);
  if (agents.filter((a) => a.available).length > 1) {
    out.push(t.border("─".repeat(Math.min(w, 48))));
    out.push(`${t.bold(pad("All", 10))}${t.bold(pad(compact(all.requests), 12, true))}${fg(PALETTE.green, pad(`${money(all.cost)}${all.costMissing ? "*" : ""}`, 12, true))}${t.cyan(pad(compact(all.tokens), 12, true))}`);
  }
  const versus = totalsVersus(agents, range);
  if (versus) out.push("", t.soft(versus));
  if (all.costMissing) out.push("", t.muted("* leaves out agents with no cost figure (agy is quota-based)."));
  return out.map((l) => clip(l, w));
}

export function gateForm(g: GateItem, cursor: number, picked: Set<string>, typed: string, w: number, git: GateGit | null = null): string[] {
  const out = [t.accent(g.title), t.muted(`${g.routine} · ${g.step}`), t.border("─".repeat(Math.min(w, 48))), ...markdownLines(g.body, w - 2).slice(0, 14), ""];
  if (g.input === "text") {
    return [...out, paintRow(`${t.cyan("›")} ${t.fg(typed)}${t.cyan("▌")}`, w, PALETTE.darkTitanium), t.muted(`${[...typed.trim()].length} characters · Enter sends`)];
  }
  const project = gateGitRows(git, w);
  if (project.length) out.push(...project, "");
  g.options.forEach((o, i) => {
    const on = picked.has(o.id);
    const rawBox = g.multi ? (on ? "[x]" : "[ ]") : on ? "(•)" : "( )";
    const box = on ? t.green(rawBox) : t.muted(rawBox);
    out.push(selectRow(`${box} ${t.fg(o.label)}${o.detail ? t.muted(`  ${o.detail}`) : ""}`, i === cursor, w));
  });
  return out;
}

const WHO = {
  user: t.badge("You", PALETTE.cyan, PALETTE.selectedBg),
  assistant: t.badge("Agent", PALETTE.purple, "#1e1b2e"),
  tool: t.muted("tool"),
  result: t.muted("result"),
  marker: t.border("—"),
} as const;

/** A session's messages as wrapped lines, oldest first, with a heading above each. */
export function transcriptLines(entries: Entry[], w: number): string[] {
  const out: string[] = [];
  for (const e of entries) {
    if (!e.text.trim() && e.kind !== "marker") continue;
    const quiet = e.kind === "tool" || e.kind === "result";
    const body = quiet ? wrap(e.text.trim(), w - 2).slice(0, 2) : (e.kind === "marker" ? wrap(e.text.trim(), w - 2) : markdownLines(e.text, w - 2)).slice(0, 60);
    out.push(`${WHO[e.kind]}${e.tool ? t.cyan(` ${e.tool}`) : ""}`, ...body.map((l) => (quiet ? t.muted(`  ${l}`) : `  ${l}`)), "");
  }
  return out;
}
