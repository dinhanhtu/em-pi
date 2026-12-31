// Pure list logic: no DOM, so it is unit-tested with bun.

import { paneHash } from "./hash.ts";
import type { AgentTotal, AlertItem, Pin, Project, OpenTarget, SessionAgent, Entry, Pane, QuotaProvider, SessionRow, Status, SystemInfo, Task, TaskDetail } from "./types.ts";

const RANK: Record<Status, number> = { attention: 0, idle: 1, working: 2 };

export const projectOf = (cwd: string): string => cwd.split("/").filter(Boolean).pop() || cwd;

/** What the Projects screen says about where a tap opens a pane; null until the host answers. The pty case reads "this app" because it is the dashboard's own process, not a terminal the person has. */
export function openHint(target?: OpenTarget): string | null {
  if (!target) return null;
  return target === "pty" ? "Opens in this app" : `Opens in ${target}`;
}

/** Pinned panes first, in the order they were pinned; then needs-you, idle, working, most recent change first within a group. An idle agent has finished and waits for your next prompt; a working one needs nothing from you. */
export function sortPanes(panes: Pane[]): Pane[] {
  return [...panes].sort((a, b) => {
    if (a.pinnedAt !== null || b.pinnedAt !== null) return a.pinnedAt === null ? 1 : b.pinnedAt === null ? -1 : a.pinnedAt - b.pinnedAt;
    return RANK[a.status] - RANK[b.status] || b.lastChange - a.lastChange;
  });
}

/**
 * The pane next to this one in the order the list showed (previous is by -1), so a walk through the panes costs one tap
 * a step instead of two. Null at either end, and when this pane is not in that order at all (a link from a notification
 * that arrived before the list did): then no arrow is drawn rather than one that guesses.
 */
export function paneNeighbour(order: string[], id: string, by: 1 | -1): string | null {
  const at = order.indexOf(id);
  if (at < 0) return null;
  return order[at + by] ?? null;
}

/** Where a sent message or answered prompt leaves to: nowhere, the list, or the next pane of the walk (the list at its end). */
export function afterSendHash(back: boolean, next: boolean, nextId: string | null): string | null {
  if (!back) return null;
  return next && nextId ? paneHash(nextId) : "#/panes";
}

/** What to call a pane: the name it was given, else its project folder. */
export const paneTitle = (p: { name?: string | null; cwd: string }): string => p.name || projectOf(p.cwd);

/** A one-tap banner shown inside one pane when other agent panes are waiting on you (since PaneView hides the bottom bar). */
export function otherWaitingNotice(panes: Pane[] | null | undefined, currentPaneId: string): { label: string; href: string } | null {
  if (!panes) return null;
  const waiting = sortPanes(panes).filter((p) => p.paneId !== currentPaneId && p.agent !== null && p.status === "attention");
  if (waiting.length === 0) return null;
  if (waiting.length === 1) return { label: `${paneTitle(waiting[0]!)} needs you`, href: paneHash(waiting[0]!.paneId) };
  return { label: `${waiting.length} other panes need you`, href: "#/panes" };
}

/**
 * How often the app-wide pane poll runs: every 5 s where the list is on screen (and the share target), else every 15 s, which is
 * enough for the "needs you" count on the tab bar. A pane's own view, terminal or transcript polls what it shows itself.
 */
export const panesPollMs = (route: string): number => (route === "panes" || route === "share" ? 5000 : 15_000);

/** The branch line of a pane's card: "main · 3 changed · ↑2 ↓1"; a detached HEAD shows its commit. Null when the folder is no repository. */
export function gitLabel(git: Pane["git"]): string | null {
  if (!git) return null;
  const parts = [git.branch ?? `detached ${git.head ?? ""}`.trim()];
  if (git.changed > 0) parts.push(`${git.changed} changed`);
  const sync = [git.ahead > 0 ? `↑${git.ahead}` : "", git.behind > 0 ? `↓${git.behind}` : ""].filter(Boolean).join(" ");
  if (sync) parts.push(sync);
  return parts.join(" · ");
}

/** The last commit of a project, as its row shows it: "2h ago: fix the thing"; null without a subject. */
export function commitLine(git: { subject: string | null; at: number | null } | null, now = Date.now()): string | null {
  if (!git?.subject) return null;
  return git.at ? `${agoLabel(git.at, now)}: ${git.subject}` : git.subject;
}

/** Agents whose permission dialog the server can read and answer (`APPROVAL_AGENTS` in mobile/approval.ts). */
export const canApprove = (agent: string | null): boolean => agent === "omp" || agent === "claude" || agent === "gemini" || agent === "opencode";

export const filterPanes = (panes: Pane[], showAll: boolean): Pane[] => (showAll ? panes : panes.filter((p) => p.agent !== null));

/** The session title only where the card shows it, under a pane with no name, so a match always has a reason on screen. */
const shownTitle = (p: Pane): string => (p.name ? "" : p.sessionTitle ?? "");

/** Panes whose name, session title, project, path, target, agent, status, last prompt, last reply (the whole of it, not just the card's shortened line) or the text on the pane's screen contain every word of `query`. */
export function searchPanes(panes: Pane[], query: string): Pane[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return panes;
  return panes.filter((p) => {
    const text = `${p.name ?? ""} ${shownTitle(p)} ${projectOf(p.cwd)} ${p.cwd} ${p.target} ${p.agent ?? ""} ${p.context?.provider ?? ""} ${p.status} ${p.lastPrompt ?? ""} ${p.lastReply ?? ""} ${p.lastReplyMd ?? ""} ${p.preview}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** Where a search word was found in text the card does not show: before, the word as typed in the text, and after, cut to a short line. */
export interface SearchHit { where: "reply" | "screen"; before: string; hit: string; after: string }

const CONTEXT = 40;

/**
 * The first search word that only the long text holds: not in the name, folder, target, agent, status, last prompt or the card's
 * short reply, but in the whole last reply or on the pane's screen. Null when every word shows on the card, or there is no search.
 */
export function searchHit(p: Pane, query: string): SearchHit | null {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = `${p.name ?? ""} ${shownTitle(p)} ${projectOf(p.cwd)} ${p.cwd} ${p.target} ${p.agent ?? ""} ${p.context?.provider ?? ""} ${p.status} ${p.lastPrompt ?? ""} ${p.lastReply ?? ""}`.toLowerCase();
  for (const word of words) {
    if (shown.includes(word)) continue;
    for (const [where, text] of [["reply", p.lastReplyMd ?? ""], ["screen", p.preview]] as const) {
      const flat = text.replace(/\s+/g, " ");
      const at = flat.toLowerCase().indexOf(word);
      if (at < 0 || flat.length !== flat.toLowerCase().length) continue;
      const end = at + word.length;
      const lead = Math.max(0, at - CONTEXT);
      const tail = Math.min(flat.length, end + CONTEXT);
      return { where, before: `${lead > 0 ? "\u2026" : ""}${flat.slice(lead, at)}`, hit: flat.slice(at, end), after: `${flat.slice(end, tail)}${tail < flat.length ? "\u2026" : ""}` };
    }
  }
  return null;
}

const descendantTitles = (r: SessionRow): string => (r.children ?? []).map((c) => `${c.title} ${descendantTitles(c)}`).join(" ");

/** "anthropic/claude-sonnet-4-6" and "claude-sonnet-4-6-20250929" both read "sonnet-4-6". */
export const shortModel = (m: string): string => m.replace(/^.*\//, "").replace(/^claude-/, "").replace(/-\d{8}$/, "");

/** The small print under a sub-agent: model, input and output tokens, cost; whatever is known. */
export function usageLine(r: Pick<SessionRow, "model" | "input" | "output" | "cost" | "costEst" | "costPartial">): string {
  const cost = r.cost ? `${r.costEst ? "~" : ""}${money(r.cost)}${r.costPartial ? "+" : ""}` : "";
  const parts = [r.model && shortModel(r.model), r.input || r.output ? `in ${compact(r.input ?? 0)} · out ${compact(r.output ?? 0)}` : "", cost];
  return parts.filter(Boolean).join(" · ");
}

export const RECENT_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Sub-agents newest first at every level; unless `all`, only those updated in the last RECENT_DAYS, keeping an older one that has a recent one below it. */
export function recentSubAgents(rows: SessionRow[], all: boolean, now = Date.now()): SessionRow[] {
  const cutoff = now - RECENT_DAYS * DAY_MS;
  const walk = (list: SessionRow[]): SessionRow[] =>
    list
      .map((r) => {
        const kids = walk(r.children ?? []);
        return { ...r, children: kids.length ? kids : undefined };
      })
      .filter((r) => all || r.updated >= cutoff || r.children)
      .sort((a, b) => b.updated - a.updated);
  return walk(rows);
}

export const countRows = (rows: SessionRow[]): number => rows.reduce((n, r) => n + 1 + countRows(r.children ?? []), 0);

/** Keeps items whose searchable text contains every whitespace-separated word of `query` (any case, any order). */
export function filterWords<T>(items: T[], query: string, textOf: (item: T) => string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length === 0 ? items : items.filter((item) => {
    const text = textOf(item).toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** The tasks whose project, feature, id, description or status contain every word typed (any case, any order). */
export function filterTasks(tasks: Task[], query: string): Task[] {
  return filterWords(tasks, query, (t) => `${t.project ?? ""} ${t.feature_slug} ${t.task_id} ${t.description} ${t.status}`);
}

/** What to type into an agent to start on a task. */
export const taskPrompt = (t: Task, project: string): string => `Work on the ${project} task ${t.task_id}: ${t.description.replace(/\s+/g, " ").trim()}`;

/** The panes a task can be sent to: agents that take input, the task's own project first, then idle before working before needs-you. */
export function agentTargets(panes: Pane[], project: string): Pane[] {
  const rank: Record<Status, number> = { idle: 0, working: 1, attention: 2 };
  return panes
    .filter((p) => p.agent)
    .sort((a, b) => Number(projectOf(b.cwd) === project) - Number(projectOf(a.cwd) === project) || rank[a.status] - rank[b.status]);
}

export function filterSessions(rows: SessionRow[], agent: "all" | SessionAgent, query: string): SessionRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(
    (r) => (agent === "all" || r.agent === agent) && (!q || `${r.title} ${r.project} ${r.cwd} ${descendantTitles(r)}`.toLowerCase().includes(q)),
  );
}

/** How long a run has been going: "just started", "12 min", "1h 05m". */
export function runLength(startMs: number, now = Date.now()): string {
  const m = Math.floor(Math.max(0, now - startMs) / 60000);
  if (m < 1) return "just started";
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

export const sizeLabel = (n: number): string => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export const STATUS_LABEL: Record<Status, string> = { attention: "needs you", working: "working", idle: "idle" };

export const agoLabel = (ms: number, now = Date.now()): string => {
  const t = timeAgo(ms, now);
  return t === "now" ? "just now" : `${t} ago`;
};

export type Block = { type: "entry"; entry: Entry } | { type: "tools"; entries: Entry[] };

/** Runs of tool calls and their results collapse into one block: a phone cannot read twenty of them.
 *  An entry carrying images stays outside it, so a screenshot is not hidden behind a fold. */
export function groupEntries(entries: Entry[]): Block[] {
  const blocks: Block[] = [];
  for (const entry of entries) {
    const last = blocks[blocks.length - 1];
    if ((entry.kind === "tool" || entry.kind === "result") && !entry.images?.length) {
      if (last?.type === "tools") last.entries.push(entry);
      else blocks.push({ type: "tools", entries: [entry] });
    } else blocks.push({ type: "entry", entry });
  }
  return blocks;
}

/** "2h 10m" / "3d 4h" until a unix-seconds reset, "now" once passed. */
export function resetLabel(resetsAtSec: number, nowMs = Date.now()): string {
  const m = Math.max(0, Math.round((resetsAtSec * 1000 - nowMs) / 60000));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

export type QuotaTone = "ok" | "warn" | "bad";
export const quotaTone = (remaining: number): QuotaTone => (remaining >= 40 ? "ok" : remaining >= 15 ? "warn" : "bad");

/** One window's short text ("5h 12% (resets in 2h 10m)" when low, "5h 80%" when healthy) and tone. */
export function quotaPart(w: { key: string; label?: string; remaining: number; resetsAt?: number | null }, now = Date.now()): { key: string; text: string; tone: QuotaTone } {
  const tone = quotaTone(w.remaining);
  const pct = w.remaining < 10 ? w.remaining.toFixed(1) : Math.round(w.remaining);
  const reset = tone !== "ok" && w.resetsAt ? ` (resets in ${resetLabel(w.resetsAt, now)})` : "";
  return { key: w.key, text: `${w.label ?? w.key} ${pct}%${reset}`, tone };
}

export function etaLabel(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

const worseTone = (a: QuotaTone, b: QuotaTone): QuotaTone => {
  const rank: Record<QuotaTone, number> = { ok: 0, warn: 1, bad: 2 };
  return rank[b] > rank[a] ? b : a;
};

/** The tightest window per provider, for the collapsed quota line ("agy 5h 32%"): one short fact each, a blocked provider before a healthy one so a cut line loses the least; every window and reset time is a tap away. */
/** "1 pane · working", "3 panes · 2 working" or "2 panes · idle" for the panes drawing on a provider, or null when none are. */
export function panesUsing(panes: { open: number; working: number } | undefined): string | null {
  if (!panes || panes.open === 0) return null;
  const state = panes.working === 0 ? "idle" : panes.open === 1 ? "working" : `${panes.working} working`;
  return `${panes.open} ${panes.open === 1 ? "pane" : "panes"} \u00b7 ${state}`;
}

export function quotaWorst(providers: QuotaProvider[], opts?: { includePace?: boolean }): { id: string; label: string; text: string; tone: QuotaTone }[] {
  const rank: Record<QuotaTone, number> = { bad: 0, warn: 1, ok: 2 };
  const includePace = opts?.includePace ?? false;
  return providers
    .filter((p) => p.windows.length > 0)
    .map((p) => {
      const w = p.windows.reduce((a, b) => (b.remaining < a.remaining ? b : a));
      const pct = w.remaining < 10 ? w.remaining.toFixed(1) : String(Math.round(w.remaining));
      const name = p.windows.length > 1 ? `${w.label ?? w.key} ` : "";
      let tone = quotaTone(w.remaining);
      let extra = "";
      if (includePace && w.pace?.paceIndex != null && w.pace.etaHours != null && w.pace.paceIndex > 1.0 && w.pace.etaHours > 0) {
        extra = ` ${w.pace.paceIndex.toFixed(1)}x ~${etaLabel(w.pace.etaHours)}`;
        tone = worseTone(tone, w.pace.paceIndex > 1.5 ? "bad" : "warn");
      }
      return { id: p.id, label: p.label, text: `${name}${pct}%${p.staleAt === undefined ? "" : " stale"}${extra}`, tone };
    })
    .sort((a, b) => rank[a.tone] - rank[b.tone]);
}


/** 1.2K / 3.4M / 5.6B for token and request counts. */
export function compact(n: number): string {
  const units: [number, string][] = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [size, unit] of units) {
    if (Math.abs(n) >= size) {
      const v = n / size;
      return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")}${unit}`;
    }
  }
  return String(Math.round(n));
}

/** How full a context is, as a percent, or null when the window is unknown. */
export const contextPercent = (c: { tokens: number; window: number | null }): number | null => (c.window ? Math.min(100, (c.tokens / c.window) * 100) : null);

/** Green until a context is 70% full, amber to 90%, then red: when an agent will compact or slow down. */
export const contextTone = (percent: number): QuotaTone => (percent < 70 ? "ok" : percent < 90 ? "warn" : "bad");

/** The collapsed account strip: who, and the few numbers worth seeing without opening it. */
export function accountSummary(a: { agent: string; provider: string | null; account: string | null; windows: { key: string; remaining: number; resetsAt?: number | null }[]; candidates?: unknown[]; canDetect?: boolean; context?: { tokens: number; window: number | null }; compactions?: { lastHour: number } }, now = Date.now()): { who: string; parts: { text: string; tone: QuotaTone }[] } {
  const who = [a.agent, a.provider && a.provider !== a.agent ? a.provider : null, a.account].filter(Boolean).join(" \u00b7 ");
  // A window that is running low says when it refills, which is the reason to open the strip; a healthy one needs no date.
  const parts: { text: string; tone: QuotaTone }[] = a.windows.map((w) => {
    const p = quotaPart(w, now);
    return { text: p.text, tone: p.tone };
  });
  if (parts.length === 0 && a.candidates?.length) parts.push({ text: "account not known", tone: "warn" });
  else if (parts.length === 0 && a.canDetect) parts.push({ text: "account not known", tone: "warn" });
  const c = cardContext(a.context);
  if (c) parts.push(c);
  const k = compactedPart(a.compactions);
  if (k) parts.push(k);
  return { who, parts };
}

/** Compactions within an hour that say the room fills straight back up: one is routine, two are a pattern worth a fresh session. */
export const COMPACTED_WARN = 2;

/** "compacted 3\u00d7 in 1h" in a warning tone once the hour holds enough of them; null before. */
export function compactedPart(c: { lastHour: number } | null | undefined): { text: string; tone: QuotaTone } | null {
  return c && c.lastHour >= COMPACTED_WARN ? { text: `compacted ${c.lastHour}\u00d7 in 1h`, tone: "warn" } : null;
}

/** Where an agent whose window is unknown (Claude Code logs no suffix for a 1M model) starts to be worth compacting; the Compact button uses it too. */
export const UNKNOWN_WINDOW_WARN = 200_000;

/** What a pane card says about the context: "context 25%" with a window, "context 182K" without, and the tone. Null when there is no context. */
export function cardContext(c: { tokens: number; window: number | null } | null | undefined): { text: string; tone: QuotaTone } | null {
  if (!c) return null;
  const pct = contextPercent(c);
  if (pct === null) return { text: `context ${compact(c.tokens)}`, tone: c.tokens >= UNKNOWN_WINDOW_WARN ? "warn" : "ok" };
  return { text: `context ${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`, tone: contextTone(pct) };
}

/** "142K of 1M · 14%" with a window, "142K" without. */
export function contextLabel(c: { tokens: number; window: number | null }): string {
  const pct = contextPercent(c);
  return pct === null ? compact(c.tokens) : `${compact(c.tokens)} of ${compact(c.window!)} \u00b7 ${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
}

export const money = (n: number): string => (n >= 100 ? `$${Math.round(n)}` : n >= 1 ? `$${n.toFixed(2)}` : n > 0 ? `$${n.toFixed(3)}` : "$0");

/** omp stores folders as "-Develop-koufu-v1" (path with / replaced by -): show the project part. */
export const folderLabel = (folder: string): string => folder.replace(/^-?(?:[^-]+-)?Develop-/, "").replace(/^-+/, "") || folder;

/** "$149 · 570M tokens"; agy has no price, so it shows tokens only. */
export const totalsLabel = (t: { cost: number | null; tokens: number }): string => `${t.cost ? `${money(t.cost)} · ` : ""}${compact(t.tokens)} tokens`;

/** "in 2.1M · out 1.3M · cache 707M": what a session read fresh, wrote, and re-read from the cache, which is most of the total. "" when the agent does not log the split. */
export function tokenSplit(t: { tokens: number; input?: number; output?: number }): string {
  if (!t.input && !t.output) return "";
  const cache = t.tokens - (t.input ?? 0) - (t.output ?? 0);
  return [`in ${compact(t.input ?? 0)}`, `out ${compact(t.output ?? 0)}`, ...(cache > 0 ? [`cache ${compact(cache)}`] : [])].join(" \u00b7 ");
}

/** What the last reply used, beside the running total: "latest in 2 · out 900 · cache 168K". */
export const lastSplit = (l: { input: number; output: number; cache: number }): string => `latest in ${compact(l.input)} \u00b7 out ${compact(l.output)} \u00b7 cache ${compact(l.cache)}`;

/** "own 4.1M + sub-agents 54.8M" for a session that spawned sub-agents, else "". */
export const splitLabel = (t: { own?: number; subagents?: number }): string =>
  t.subagents ? `own ${compact(t.own ?? 0)} + sub-agents ${compact(t.subagents)}` : "";

/** Newest images in a session's recent entries, oldest first, without repeats. */
export function recentImages(entries: Entry[], max = 8): string[] {
  return [...new Set(entries.flatMap((e) => e.images ?? []))].slice(-max);
}

/** Totals over the sessions on screen. agy rows carry tokens but no price, so cost covers the rest. */
export function summarizeSessions(rows: SessionRow[]): { count: number; cost: number; tokens: number; unpriced: boolean } {
  return {
    count: rows.length,
    cost: rows.reduce((n, r) => n + (r.cost ?? 0), 0),
    tokens: rows.reduce((n, r) => n + (r.tokens ?? 0), 0),
    unpriced: rows.some((r) => r.agent === "agy"),
  };
}

/** The listed sessions' totals as one line: "198 sessions · $9857 (agy has no price) · 23.2B tokens incl. cached · latest 100 per agent". */
export function sessionsLine(sum: ReturnType<typeof summarizeSessions>, cappedAt: number | null): string {
  const cost = sum.cost === 0 && sum.unpriced ? "no price (agy has none)" : `${money(sum.cost)}${sum.unpriced ? " (agy has no price)" : ""}`;
  return [`${sum.count} ${sum.count === 1 ? "session" : "sessions"}`, cost, `${compact(sum.tokens)} tokens incl. cached`, cappedAt === null ? "" : `latest ${cappedAt} per agent`].filter(Boolean).join(" · ");
}

export function bytesLabel(n: number): string {
  const gb = n / 1024 ** 3;
  return gb >= 100 ? `${Math.round(gb)} GB` : gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`;
}

export function compactBytesLabel(n: number): string {
  const gb = n / 1024 ** 3;
  if (gb >= 100) return `${Math.round(gb)}G`;
  if (gb >= 1) return `${Math.abs(gb - Math.round(gb)) < 0.05 ? Math.round(gb) : gb.toFixed(1)}G`;
  return `${Math.round(n / 1024 ** 2)}M`;
}

/**
 * The host's battery, CPU, RAM and disk as one short figure each, with the tone the strip's bars use. A battery that is
 * charging or full never reads as low; disk is judged by what is free, the others by what is used.
 */
export function systemParts(s: SystemInfo): { key: "battery" | "cpu" | "ram" | "disk"; text: string; tone: QuotaTone }[] {
  const out: { key: "battery" | "cpu" | "ram" | "disk"; text: string; tone: QuotaTone }[] = [];
  if (s.battery) out.push({ key: "battery", text: `battery ${s.battery.percent}%`, tone: s.battery.status !== "Discharging" ? "ok" : quotaTone(s.battery.percent) });
  if (s.cpu) out.push({ key: "cpu", text: `CPU ${s.cpu.percent}%`, tone: quotaTone(100 - s.cpu.percent) });
  if (s.memory) {
    const used = (s.memory.usedBytes / s.memory.totalBytes) * 100;
    out.push({ key: "ram", text: `RAM ${Math.round(used)}%`, tone: quotaTone(100 - used) });
  }
  if (s.disk) {
    const free = (s.disk.freeBytes / s.disk.totalBytes) * 100;
    out.push({ key: "disk", text: `disk ${bytesLabel(s.disk.freeBytes)} free`, tone: quotaTone(free) });
  }
  return out;
}

/** Compact severity-sorted figures for the bottom PC status strip: bad -> warn -> ok (stable Bat, CPU, RAM, Disk). */
export function compactSystemParts(s: SystemInfo): { key: "battery" | "cpu" | "ram" | "disk"; text: string; tone: QuotaTone }[] {
  const rank: Record<QuotaTone, number> = { bad: 0, warn: 1, ok: 2 };
  const out: { key: "battery" | "cpu" | "ram" | "disk"; text: string; tone: QuotaTone }[] = [];
  if (s.battery) out.push({ key: "battery", text: `Bat ${s.battery.percent}%`, tone: s.battery.status !== "Discharging" ? "ok" : quotaTone(s.battery.percent) });
  if (s.cpu) out.push({ key: "cpu", text: `CPU ${s.cpu.percent}%`, tone: quotaTone(100 - s.cpu.percent) });
  if (s.memory) {
    const used = (s.memory.usedBytes / s.memory.totalBytes) * 100;
    out.push({ key: "ram", text: `RAM ${Math.round(used)}%`, tone: quotaTone(100 - used) });
  }
  if (s.disk) {
    const free = (s.disk.freeBytes / s.disk.totalBytes) * 100;
    out.push({ key: "disk", text: compactBytesLabel(s.disk.freeBytes), tone: quotaTone(free) });
  }
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

export function minutesLabel(min: number): string {
  return min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`;
}

/** Adds the messages of the newest page that the reader does not have yet; a gap (none of the shown ones in it) starts over from that page. */
export function mergeLatest(shown: Entry[], newest: Entry[]): Entry[] {
  const seen = new Set(shown.map((e) => e.id));
  const fresh = newest.filter((e) => !seen.has(e.id));
  if (!fresh.length) return shown;
  return shown.length === 0 || seen.has(newest[0]!.id) ? [...shown, ...fresh] : newest;
}

/** Size that fits `w`×`h` inside a `max` square, never enlarging. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

const ANSI = /\x1b\[[0-9;:?]*[A-Za-z]/g;
const CHAR_EM = 0.6; // width of a monospace character in em, close enough for the UI monospace fonts

/** Widest line of a screen, in characters, without its colour codes. */
export function screenCols(text: string): number {
  let cols = 0;
  for (const line of text.replace(ANSI, "").split("\n")) cols = Math.max(cols, [...line.trimEnd()].length);
  return cols;
}

/**
 * Font size (px, in half steps) at which `cols` characters fill `width` px, kept between `min` and `max`: a narrow screen
 * grows to fill the phone's width, a wide one shrinks, and at `min` the screen scrolls sideways (or wraps). Until the
 * width is measured it is the usual 12 px.
 */
export function fitFont(width: number, cols: number, min = 8, max = 16): number {
  if (cols <= 0 || width <= 0) return Math.min(max, Math.max(min, 12));
  return Math.min(max, Math.max(min, Math.floor((width / (cols * CHAR_EM)) * 2) / 2));
}

const RULE = /^[\s\u2500\u2501\u2550\u254c\u254d\u2504\u2505\u2508\u2509_-]*[\u2500\u2501\u2550\u254c\u254d\u2504\u2505\u2508\u2509][\s\u2500\u2501\u2550\u254c\u254d\u2504\u2505\u2508\u2509_-]*$/;
const ANSI_SPLIT = /(\x1b\[[0-9;:?]*[A-Za-z])/;

/** Characters of `size` px text that fit `width` px. */
export const colsFor = (width: number, size: number): number => (width > 0 && size > 0 ? Math.floor(width / (size * CHAR_EM)) : 0);

/**
 * A horizontal rule (a row of box-drawing lines) is as wide as the terminal, which wraps into several rows on a phone
 * and no longer looks like one line. Those rows are cut to `cols` characters; colour codes are kept, other rows are untouched.
 */
export function clipRules(text: string, cols: number): string {
  if (cols < 8) return text;
  return text
    .split("\n")
    .map((line) => {
      const plain = line.replace(ANSI, "");
      if ([...plain].length <= cols || !RULE.test(plain)) return line;
      let left = cols;
      return line
        .split(ANSI_SPLIT)
        .map((part) => {
          if (part.startsWith("\x1b")) return part;
          const chars = [...part].slice(0, left);
          left -= chars.length;
          return chars.join("");
        })
        .join("");
    })
    .join("\n");
}

export const MIN_BUMP = -2;
export const MAX_BUMP = 12;

/** The screen's font size once the reader has asked for `bump` px more or less than the default; kept readable and at most 24 px. */
export const bumpFont = (base: number, bump: number): number => Math.min(24, Math.max(6, base + Math.max(MIN_BUMP, Math.min(MAX_BUMP, bump))));

/** Where a scrolled box sits: within `edge` px of its top, or of its bottom (a box that does not overflow is both). */
export function scrollEnds(scrollTop: number, scrollHeight: number, clientHeight: number, edge = 48): { atTop: boolean; atBottom: boolean } {
  return { atTop: scrollTop < edge, atBottom: scrollHeight - scrollTop - clientHeight < edge };
}

/** The older page to read on its own when the reader reaches the top of a transcript, or null when nothing should load:
 * older messages have to exist, the reader has to be scrolled up (not text that fits the screen, where the top is the
 * bottom too), and nothing may be loading, being selected, or gone. */
export function olderOnTop(
  ends: { atTop: boolean; atBottom: boolean },
  state: { cursor: number | null; busy: boolean; selecting: boolean; gone: boolean },
): number | null {
  if (!ends.atTop || ends.atBottom) return null;
  if (state.busy || state.selecting || state.gone) return null;
  return state.cursor;
}

/** Seconds left as m:ss, for a pairing code's countdown. */
export function countdownLabel(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** `text` cut into the parts that are `query` (any case) and the parts between, for showing a match. */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const out: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (let i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, at)) {
    if (i > at) out.push({ text: text.slice(at, i), hit: false });
    out.push({ text: text.slice(i, i + q.length), hit: true });
    at = i + q.length;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}

/** How far back a search has read, as a percentage of the file; null when the cursor is not a position in it (agy's history). */
export function searchedPercent(cursor: number | null, size: number): number | null {
  if (cursor === null) return 100;
  return size > 0 && cursor <= size ? Math.floor((1 - cursor / size) * 100) : null;
}

/** Projects whose name contains every word of the query (any case); with no query, all of them. */
export function filterProjects(projects: Project[], query: string): Project[] {
  return filterWords(projects, query, (p) => p.name);
}

/** Who or what a pinned entry is, for the pin lists. */
export const pinWho = (kind: Pin["kind"]): string => (kind === "user" ? "You" : kind === "assistant" ? "Agent" : kind === "tool" ? "Tool call" : "Tool result");

/** Pinned messages whose project, session title, kind or snippet contain every typed word (any case). */
/** Distinct projects represented in a list of pins (most recently pinned order preserved). */
export function pinProjects(pins: readonly Pin[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of pins) if (p.project) counts.set(p.project, (counts.get(p.project) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count }));
}

export function filterPins(pins: Pin[], query: string, project = "all"): Pin[] {
  const scoped = project === "all" ? pins : pins.filter((p) => p.project === project);
  return filterWords(scoped, query, (p) => `${p.project ?? ""} ${p.title ?? ""} ${pinWho(p.kind)} ${p.snippet}`);
}

/** What a pin lists for an entry: a tool result is led by the tool's name, as its summary line is. */
export const pinSnippet = (e: Pick<Entry, "kind" | "text" | "tool">): string => (e.kind === "result" ? `${e.tool ?? "result"}: ${e.text}` : e.text);

/** The line under a ranked model or project: requests, the token total (when the headline is cost), and the output tokens. */
export function rankSub(r: { requests: number; input: number; output: number; cacheRead: number; cacheWrite: number }, showTotal: boolean): string {
  const parts = [`${compact(r.requests)} requests`];
  if (showTotal) parts.push(`${compact(r.input + r.output + r.cacheRead + r.cacheWrite)} tokens`);
  parts.push(`${compact(r.output)} output`);
  return parts.join(" · ");
}

/** All agents added together. `costMissing` is true when an agent that ran has no cost (agy is quota-based), so the sum leaves it out. */
export function sumTotals(agents: AgentTotal[]): { requests: number; cost: number; tokens: number; costMissing: boolean } {
  const live = agents.filter((a) => a.available);
  return {
    requests: live.reduce((n, a) => n + a.requests, 0),
    cost: live.reduce((n, a) => n + (a.cost ?? 0), 0),
    tokens: live.reduce((n, a) => n + a.tokens, 0),
    costMissing: live.some((a) => a.cost === null && a.requests > 0),
  };
}

/** The one-line form of the totals table: "948 requests · $31.83 · 134M tokens". */
export function totalsSummary(agents: AgentTotal[]): string {
  const all = sumTotals(agents);
  if (all.requests === 0) return "no requests yet";
  return `${all.requests === 1 ? "1 request" : `${compact(all.requests)} requests`} · ${money(all.cost)}${all.costMissing ? "*" : ""} · ${compact(all.tokens)} tokens`;
}

/** The note under the totals table: tokens count cached ones, so the figure reads in the billions next to a few thousand requests. */
export function totalsNote(costMissing: boolean): string {
  return `Tokens include cached ones.${costMissing ? " * leaves out agents with no cost figure (agy is quota-based)." : ""}`;
}

/** Whether a pane's screen error says the pane is gone (the server's words in mobile/screen.ts): the view then offers the way back instead of tools that can only fail. */
export function paneGone(error: string | null | undefined): boolean {
  return error === "Pane no longer exists.";
}

/** Whether a pane's screen error says the link's pane address is not one this dashboard uses (an older link, or a shared one whose % encoding was flattened): no pane can ever answer it, so like a closed pane the view stops asking. */
export const badPaneId = (error: string | null | undefined): boolean => error === "Bad pane id.";
/** A rex pane (id "rx:<short>"): rex has no attach, so a browser terminal cannot reach it. */
export const rexPane = (id: string): boolean => id.startsWith("rx:");

/** Whether a failed transcript read says the session file itself is gone (its 404). A blip or an unreachable dashboard says the phone blinked: the next read may still work, so only the 404 stops the asking. */
export const sessionGone = (err: unknown): boolean => (err as { status?: number } | null)?.status === 404;

/** The statuses the tunnel answers with while the dashboard is down: 502-504, and Cloudflare's own 521-524 and 530 (its error 1033, no tunnel connected), which the log showed as one failed Console poll a second for 40 s. */
export const gatewayStatus = (status: number): boolean => (status >= 502 && status <= 504) || (status >= 521 && status <= 524) || status === 530;

/** What to tell the reader when the server answered with something that is not JSON, or (status 0) did not answer at all: the browser's own text for that ("Failed to fetch", "Load failed") says nothing a person can act on. */
export function badReply(status: number): string {
  if (status === 0) return "The dashboard can't be reached. Check the connection and try again.";
  if (status === 401 || status === 403) return "Signed out. Reload the page to sign in again.";
  if (gatewayStatus(status)) return `The dashboard can't be reached (${status}). Try again in a moment.`;
  if (status >= 200 && status < 300) return "The server sent a page instead of data. Reload the app to update it.";
  return `The server sent an unexpected reply (${status}).`;
}

/** What a project row says when the open failed: tmux's own words ("tmux could not open it: no server running on /tmp/tmux-1000/default") name a tool the phone never sees, and the list's error line is off-screen when the tapped row is not. Other refusals already read plain. */
export function openFailNote(error: string): string {
  if (error.startsWith("tmux could not open it")) return "The workstation's terminal would not open a window. Try again in a moment, or open the project at the computer.";
  return error;
}

/** Whether a failed request is one the server may still be finishing: no answer at all, or a proxy timeout (502-504). A call that does something on the workstation (opening a project) can have done it even though its reply never arrived, so the caller checks before calling it failed or repeating it. */
export function mayStillRun(err: unknown): boolean {
  return err instanceof TypeError || (err as { blip?: boolean } | null)?.blip === true;
}

/** Whether a failed poll is kept off the screen: the first miss of a refresh, on a view that already has data, when the server only could not be reached (a restart after each deploy takes a few seconds). A real error, a second miss, or a view with nothing to show yet is always shown. */
export function quietMiss(err: unknown, misses: number, hadData: boolean): boolean {
  return mayStillRun(err) && hadData && misses === 1;
}

/** What a project row says about an open whose reply never arrived: the window may still be opening, so the row re-checks the live list instead of crying failed or letting an impatient retry open a second window. true = it did open, false = a reachable server says it did not, null = the dashboard stayed unreachable so nothing can be concluded. */
export function openBlipNote(opened: boolean | null): string {
  if (opened === true) return "It opened on the workstation — it is in Panes now.";
  if (opened === false) return "It did not open. Try again.";
  return "The dashboard can't be reached. Try again in a moment.";
}

/** After an open's reply never arrived, watch the project's live open count: it going up means the window did open on the workstation even though the reply did not arrive. `list` reads the project list, `wait` paces the tries; null when every try missed, so nothing can be concluded. */
export async function openRan(
  name: string,
  before: number,
  list: () => Promise<{ projects: { name: string; open: number }[] }>,
  wait: (ms: number) => Promise<void>,
  tries = 5,
  waitMs = 1200,
): Promise<boolean | null> {
  let reached = false;
  for (let i = 0; i < tries; i++) {
    await wait(waitMs);
    try {
      const { projects } = await list();
      reached = true;
      if ((projects.find((q) => q.name === name)?.open ?? 0) > before) return true;
    } catch {
      // a miss here is itself a blip or a real error; keep waiting, the window may land any second
    }
  }
  return reached ? false : null;
}

/** The label and value rows a task's detail shows; what the board has no value for is left out. */
export function taskFacts(d: TaskDetail): [string, string][] {
  const rows: [string, string | null][] = [
    ["Phase", d.phase],
    ["File", d.file_path?.replace(/`/g, "") ?? null],
    ["Spent", d.time_spent_mins ? `${minutesLabel(Math.round(d.time_spent_mins))}${d.human_time_mins ? ` (${minutesLabel(Math.round(d.human_time_mins))} by hand)` : ""}` : d.human_time_mins ? `${minutesLabel(Math.round(d.human_time_mins))} by hand` : null],
    ["Tokens", d.total_tokens ? `${compact(d.total_tokens)}${d.tokens_estimated ? " (estimate)" : ""}` : null],
    ["Done by", d.implementer],
    ["Lane", d.lane],
    ["Updated", d.updated_at ? d.updated_at.slice(0, 16).replace("T", " ") : null],
  ];
  return rows.filter((r): r is [string, string] => r[1] !== null);
}

/** Why a picked picture could not be attached, naming what was picked so a report says more than "nothing happened". */
export function attachFailure(err: unknown, file: { name?: string; type?: string; size?: number }): string {
  const why = err instanceof Error && err.message ? err.message : typeof err === "string" && err ? err : "unknown error";
  const what = `${file.name || "picture"} (${file.type || "unknown type"}, ${file.size ?? 0} bytes)`;
  return `Could not attach ${what}: ${why}`;
}

/** What a search through many sessions covered, so a short list is not mistaken for a complete one. */
export function searchedNote(found: { results: unknown[]; searched: number; total: number; partial: boolean }): string {
  const n = found.results.length;
  const hits = n === 0 ? "No session has those words" : `${n} session${n === 1 ? "" : "s"} with those words`;
  const covered = found.partial ? `looked through ${found.searched} of the latest ${found.total}; pick one agent to go further` : `looked through the latest ${found.total}`;
  return `${hits} · ${covered}`;
}

const DRAFT_DAYS = 7;
const DRAFT_MAX = 20000;

/** A saved half-written message for storing: empty text saves nothing. */
export function packDraft(text: string, now: number): string | null {
  return text.trim() ? JSON.stringify({ t: text.slice(0, DRAFT_MAX), at: now }) : null;
}

/** The text of a saved draft, or "" when there is none, it is damaged, or it is older than a week (pane ids are reused). */
export function unpackDraft(raw: string | null, now: number): string {
  if (!raw) return "";
  try {
    const d: unknown = JSON.parse(raw);
    if (typeof d !== "object" || d === null || !("t" in d) || !("at" in d) || typeof d.t !== "string" || typeof d.at !== "number") return "";
    return now - d.at > DRAFT_DAYS * 86_400_000 ? "" : d.t;
  } catch {
    return "";
  }
}

const RECENT_MAX = 20;

/** The messages sent lately, newest first, with `text` put first and an earlier copy of it dropped. */
export function pushRecent(list: string[], text: string): string[] {
  const t = text.trim();
  return t ? [t, ...list.filter((x) => x !== t)].slice(0, RECENT_MAX) : list;
}

/** A stored list of recent messages, or [] when it is missing or damaged. */
export function unpackRecent(raw: string | null): string[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

const ALERT_KINDS: Record<string, string> = { needs: "needs you", finish: "finished", idle: "looks idle", digest: "daily summary", budget: "budget", quota: "quota", stalled: "quiet mid-run", gate: "routine question" };

/** "needs you · 12m ago", plus "held by snooze" or "pane muted, not sent" for an alert that was never sent. */
export function alertSub(a: { kind: string | null; at: number; held: boolean; muted?: boolean }, now = Date.now()): string {
  return [a.kind ? (ALERT_KINDS[a.kind] ?? a.kind) : "alert", agoLabel(a.at, now), a.held ? "held by snooze" : a.muted ? "pane muted, not sent" : ""].filter(Boolean).join(" · ");
}

/** Where tapping an alert in Recent alerts opens: its pane, Stats, Inbox, or Monitor. */
export function alertRoute(a: Pick<AlertItem, "paneId" | "view">): string | null {
  if (a.paneId) return paneHash(a.paneId);
  if (a.view === "stats") return "#/stats";
  if (a.view === "inbox") return "#/inbox";
  if (a.view === "monitor") return "#/monitor";
  return null;
}

/** Filters Recent alerts to held/muted alerts when `heldOnly` is set, and matches every typed word across kind, title, body and held note. */
export function filterAlerts<T extends { held: boolean; muted?: boolean; kind?: string | null; title?: string; body?: string }>(alerts: T[], heldOnly: boolean, query = ""): T[] {
  const scoped = heldOnly ? alerts.filter((a) => a.held || a.muted) : alerts;
  return filterWords(scoped, query, (a) => [
    a.kind ? (ALERT_KINDS[a.kind] ?? a.kind) : "alert",
    a.title ?? "",
    a.body ?? "",
    a.held ? "held by snooze" : a.muted ? "pane muted" : "",
  ].join(" "));
}

/** Picks `raw` when it is one of `allowed`, otherwise falls back to `initial`. */
export function validChoice<T extends string>(raw: string | null, allowed: readonly T[], initial: T): T {
  return raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : initial;
}

/** What the PC panel shows when its probe does not answer with a page. A probe that never reached the dashboard
 * (`status` null, the fetch threw) is the connection; a refused proxy or sidecar carries its own reason in
 * `message` (the proxy says *"The PC sidecar is not running. Start pcnode and try again."*), which beats any guess
 * the phone could make. A reachable answer that is not a page (a sign-out, an unexpected code) falls back to the
 * generic words. `null` means the panel answered with a page, so the frame should be shown. */
export function pcPanelNote(status: number | null, message: string | null): string | null {
  if (status === null) return badReply(0);
  if (status >= 200 && status < 400) return null;
  if (status === 401) return badReply(401); // the body says only "unauthorized", which is not what to do about it
  if (message) return message;
  return `The PC panel isn't answering (${status}). Start pcnode on the PC and try again.`;
}

/** What a panel's cheap `/health` ask says while its frame is already mounted: `ok` the upstream answers and the
 * frame stays; `ask` it refused or did not answer, which the page check must confirm — only the page check's
 * answer carries the notice's words, so a blip leaves the frame alone; `none` this upstream has no health route
 * (an older pcnode, the Pi as it stands today), so the page check itself becomes the heartbeat. */
export function panelHealthAnswer(status: number | null): "ok" | "ask" | "none" {

  if (status === null) return "ask"; // the dashboard did not answer — the page check has the words for that
  if (status >= 200 && status < 400) return "ok";
  if (status === 404 || status === 405 || status === 501) return "none";
  return "ask";
}

/** What the Retry button and the line under it say while a panel stands down. The panel re-asks the page every few
 * seconds by itself, but a silent loop reads as a dead button: the tap log caught 6 *Retry* taps in 4 seconds and a
 * rage-flagged burst against a notice that was already checking. So a tap shows its work (`asking` — the button
 * reads *Checking…* and takes no more taps until the ask answers), and between asks the countdown names the next
 * one, so the reader sees the panel will come back without being poked. `nextAsk` is when the panel will ask again
 * on its own; a manual Retry moves it. */
export function panelRetryHint(o: { asking: boolean; nextAsk: number; now: number }): { label: string; busy: boolean; hint: string | null } {
  if (o.asking) return { label: "Checking…", busy: true, hint: null };
  const secs = Math.ceil((o.nextAsk - o.now) / 1000);
  const when = secs >= 1 ? `in ${secs}s` : "any second";
  return { label: "Retry", busy: false, hint: `Re-checking ${when} — it comes back by itself.` };
}

/** How long a panel's *Reload* button holds a tap while the reloaded frame has not reported its page: a healthy
 * frame answers in under a second, and a panel that stays silent is caught by the panel's own down check well
 * before this window ends. */
export const PANEL_RELOAD_SETTLE_MS = 8_000;

/** What a panel's *Reload* button says and takes: a tap puts it to work — *Reloading…*, and no further tap counts —
 * until the new frame reports its page or the settle window passes without one, so rage taps cannot stack reloads
 * and blank the panel over and over. */
export function panelReloadHint(o: { startedAt: number; now: number }): { label: string; busy: boolean } {
  if (o.startedAt <= 0 || o.now - o.startedAt >= PANEL_RELOAD_SETTLE_MS) return { label: "Reload", busy: false };
  return { label: "Reloading…", busy: true };
}

/** The info string's first word and the body of a code fence segment (the odd parts of a split on ```). */
export function fenceLang(seg: string): { lang: string; code: string } {
  const nl = seg.indexOf("\n");
  if (nl < 0) return { lang: seg.trim().toLowerCase(), code: "" };
  const [lang = ""] = seg.slice(0, nl).trim().split(/\s+/);
  return { lang: lang.toLowerCase(), code: seg.slice(nl + 1) };
}

/** Whether a card reply is long or structured enough to benefit from a Collapse/Expand toggle. */
export function isCollapsibleReply(text: string | null | undefined): boolean {
  if (!text) return false;
  return text.includes("\n") || text.length > 110;
}

/** The agents a session can be continued in, by the agent it runs in (omp or agy; the phone's HandoverBar and the text client's `h`). */
export const HANDOVER_TO: Record<string, ("omp" | "agy")[]> = { omp: ["agy"], agy: ["omp"], claude: ["omp", "agy"] };
