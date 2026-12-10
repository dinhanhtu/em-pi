// What each text screen shows, as lines. Pure: the wording, order and numbers come from the phone's own logic, so the two never disagree.

import { expiresLabel } from "../web/src/gateLogic.ts";
import { sortRuns } from "../web/src/routineLogic.ts";
import { activeMute, agoLabel, cardContext, compact, filterPanes, filterSessions, gitLabel, money, paneTitle, runLength, searchPanes, sortPanes, sumTotals, timeAgo, tokenSplit, totalsLabel } from "../web/src/logic.ts";
import type { AgentTotal, Entry, GateItem, OpenSession, Pane, Quota, RoutineRun, SessionRow, StatsRange } from "../web/src/types.ts";
import { markdownLines } from "./markdown.ts";
import { c, clip, pad, wrap } from "./term.ts";

export const TABS = ["panes", "inbox", "sessions", "stats"] as const;
export const RANGES: StatsRange[] = ["today", "7d", "30d", "all"];
export type Tab = (typeof TABS)[number];

const DOT = { attention: c.red("●"), working: c.yellow("●"), idle: c.green("●") } as const;

/** The panes the filter shows, in the phone's order (pinned first, then needs-you, idle, working). */
export const listedPanes = (panes: Pane[], showAll = false, query = ""): Pane[] => searchPanes(sortPanes(filterPanes(panes, showAll)), query);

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

const mark = (line: string, on: boolean, w: number): string => (on ? c.inverse(pad(line, w)) : line);

export function headerLines(tab: Tab, badges: Record<Tab, number>, quota: Quota | null, autopilot: string | null, w: number): string[] {
  const tabs = TABS.map((t, i) => {
    const label = `${i + 1} ${t[0]!.toUpperCase()}${t.slice(1)}${badges[t] > 0 ? ` (${badges[t]})` : ""}`;
    return t === tab ? c.inverse(` ${label} `) : ` ${label} `;
  }).join("");
  const q = (quota?.providers ?? []).filter((p) => p.windows.length).slice(0, 3).map((p) => `${p.label} ${p.windows.map((x) => `${x.key} ${Math.round(x.remaining)}%`).join(" ")}`).join(c.dim("  ·  "));
  return [pad(`${tabs}   ${c.dim(q)}`, w), autopilot ? c.yellow(pad(autopilot, w)) : c.dim("─".repeat(w))];
}

export function paneItems(panes: Pane[], sel: number, rows: number, w: number, showAll = false, query = ""): string[] {
  const list = listedPanes(panes, showAll, query);
  if (!list.length) return [c.dim(query.trim() ? "No matching panes." : showAll ? "No tmux panes found." : "No agent panes running.")];
  const out: string[] = [];
  for (let i = windowStart(sel, list.length, rows, 2); i < list.length && out.length + 2 <= rows; i++) {
    const p = list[i]!;
    const ctx = cardContext(p.context)?.text;
    const pin = p.pinnedAt !== null ? `${c.cyan("★")} ` : "";
    const mute = p.agent && activeMute(p.mutedUntil) !== null ? "muted" : "";
    const watch = p.watching ? "watching" : "";
    const facts = [p.agent ?? "shell", p.status, watch, mute, gitLabel(p.git), p.totals ? totalsLabel(p.totals) : "", p.totals ? tokenSplit(p.totals) : "", ctx, p.runStart ? `running ${runLength(p.runStart)}` : timeAgo(p.lastChange)].filter(Boolean).join(" · ");
    out.push(mark(`${DOT[p.status]} ${pin}${c.bold(paneTitle(p))}  ${c.dim(facts)}`, i === sel, w));
    out.push(c.dim(`    ${(p.lastPrompt ?? p.lastReply ?? "").replace(/\s+/g, " ")}`));
  }
  return out;
}

/** Live, failed and waiting routines shown in the TUI Inbox, urgency first. */
export const liveRuns = (runs: RoutineRun[]): RoutineRun[] =>
  sortRuns(runs.filter((r) => r.status === "running" || r.status === "failed" || r.status === "waiting")).slice(0, 5);

export function inboxItems(gates: GateItem[], runs: RoutineRun[], sel: number, rows: number, w: number, spend: (routine: string) => string = () => ""): string[] {
  const out: string[] = [];
  const live = liveRuns(runs);
  const gateRows = Math.max(1, rows - (live.length ? live.length + 2 : 0));
  if (!gates.length) out.push(c.dim("Nothing is waiting for you."));
  const gateSel = Math.min(sel, Math.max(0, gates.length - 1));
  for (let i = windowStart(gateSel, gates.length, gateRows, 1); i < gates.length && out.length < gateRows; i++) {
    const g = gates[i]!;
    out.push(mark(`${c.red("●")} ${c.bold(g.title)}  ${c.dim(`${g.routine} · ${agoLabel(Date.parse(g.created))}${expiresLabel(g) ? ` · ${expiresLabel(g)}` : ""}`)}`, i === sel, w));
  }
  if (live.length) out.push("", c.bold("Routines"));
  for (let i = 0; i < live.length; i++) {
    const r = live[i]!;
    const icon = r.status === "failed" ? c.red("✗") : r.status === "running" ? c.yellow("●") : c.cyan("…");
    const spent = spend(r.routine);
    out.push(mark(`${icon} ${r.routine} ${c.dim(`${r.status}${r.error ? `: ${r.error}` : ""}${spent ? ` · ${spent}` : ""}`)}`, gates.length + i === sel, w));
  }
  return out;
}

export function sessionItems(rows: SessionRow[], sel: number, avail: number, w: number, query = "", openBy?: ReadonlyMap<string, OpenSession>): string[] {
  const shown = listedSessions(rows, query);
  if (!shown.length) return [c.dim(query.trim() ? "No matching sessions." : "No sessions.")];
  const out: string[] = [];
  for (let i = windowStart(sel, shown.length, avail, 1); i < shown.length && out.length < avail; i++) {
    const s = shown[i]!;
    const open = openBy?.get(s.id);
    const badge = open ? `${c.green(`open ${open.label}`)} ` : "";
    const cost = s.cost ? money(s.cost) : s.tokens ? `${compact(s.tokens)} tok` : "";
    out.push(mark(`${pad(s.agent, 6)} ${pad(s.project, 16)} ${pad(s.title || "(untitled)", Math.max(10, w - (open ? 62 : 52)))} ${badge}${c.dim(`${agoLabel(s.updated)}  ${cost}`)}`, i === sel, w));
  }
  return out;
}

/** Requests, cost and tokens per agent for a range, as the phone's Stats screen lists them. */
export function statsItems(agents: AgentTotal[], range: StatsRange, w: number): string[] {
  const row = (name: string, req: string, cost: string, tok: string) => `${pad(name, 10)}${pad(req, 12, true)}${pad(cost, 12, true)}${pad(tok, 12, true)}`;
  const out = [`Range: ${RANGES.map((r) => (r === range ? c.inverse(` ${r} `) : ` ${r} `)).join("")}`, "", c.dim(row("", "Requests", "Cost", "Tokens"))];
  for (const a of agents) out.push(row(a.source, a.available ? compact(a.requests) : "–", !a.available ? "–" : a.cost === null ? "n/a" : money(a.cost), a.available ? compact(a.tokens) : "–"));
  const all = sumTotals(agents);
  if (agents.filter((a) => a.available).length > 1) out.push(c.bold(row("All", compact(all.requests), `${money(all.cost)}${all.costMissing ? "*" : ""}`, compact(all.tokens))));
  if (all.costMissing) out.push("", c.dim("* leaves out agents with no cost figure (agy is quota-based)."));
  return out.map((l) => clip(l, w));
}

export function gateForm(g: GateItem, cursor: number, picked: Set<string>, typed: string, w: number): string[] {
  const out = [c.bold(g.title), c.dim(`${g.routine} · ${g.step}`), "", ...markdownLines(g.body, w - 2).slice(0, 14), ""];
  if (g.input === "text") return [...out, `${c.cyan("›")} ${typed}${c.inverse(" ")}`, c.dim(`${[...typed.trim()].length} characters · Enter sends`)];
  g.options.forEach((o, i) => {
    const box = g.multi ? (picked.has(o.id) ? "[x]" : "[ ]") : picked.has(o.id) ? "(•)" : "( )";
    out.push(mark(`${box} ${o.label}${o.detail ? c.dim(`  ${o.detail}`) : ""}`, i === cursor, w));
  });
  return out;
}

const WHO = { user: c.cyan("You"), assistant: c.green("Agent"), tool: c.dim("tool"), result: c.dim("result"), marker: c.dim("—") } as const;

/** A session's messages as wrapped lines, oldest first, with a heading above each. */
export function transcriptLines(entries: Entry[], w: number): string[] {
  const out: string[] = [];
  for (const e of entries) {
    if (!e.text.trim() && e.kind !== "marker") continue;
    const quiet = e.kind === "tool" || e.kind === "result";
    const body = quiet ? wrap(e.text.trim(), w - 2).slice(0, 2) : (e.kind === "marker" ? wrap(e.text.trim(), w - 2) : markdownLines(e.text, w - 2)).slice(0, 60);
    out.push(`${c.bold(WHO[e.kind])}${e.tool ? c.dim(` ${e.tool}`) : ""}`, ...body.map((l) => (quiet ? c.dim(`  ${l}`) : `  ${l}`)), "");
  }
  return out;
}
