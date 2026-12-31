// Session transcript routes (contracts EPI-STR-CT-001, EPI-AGY-CT-001).
// Transcripts contain whatever the agent saw, secrets included; a configured token is required.

import { PANE_ID_RE } from "./agents.ts";
import { agyChildren, agyDir, agySessForCwd, type AgySession, findAgyConversation, listAgySessions, transcriptPath } from "./agy-sessions.ts";
import { agyOwnTokens, agyUsage } from "./agy-totals.ts";
import { agyForward, agyPage, agySearch } from "./agy-history.ts";
import { agyLineParser } from "./agy-transcript.ts";
import { routineSessions, withRoutineName } from "./routine-session-names.ts";
import { claudeChildren, claudeSessForCwd, findClaudeSession, listClaudeSessions } from "./claude-sessions.ts";
import { claudeLineParser } from "./claude-transcript.ts";
import { claudeUsage } from "./claude-usage.ts";
import type { SessionUsage } from "./usage-shape.ts";
import { requireWrite } from "./auth.ts";
import { resolveOmpTargets } from "./detect.ts";
import { sessionForPane } from "./pane-session.ts";
import { sessionTotals, totalsOfSession } from "./session-totals.ts";
import { refreshStats } from "./stats.ts";
import { agentCwdForPane } from "./proctree.ts";
import { findSessionFile, readHeader, type SessionInfo } from "./sessions.ts";
import { nestSubs } from "./nest.ts";
import { subTitles } from "./sub-titles.ts";
import { listOmpSessions, ompSubagents, parseOmpChildId, resolveOmpChild, subInfo } from "./omp-subagents.ts";
import { listPanes } from "./panes.ts";
import { readPage, type LineParser } from "./transcript.ts";
import { readForward } from "./transcript-forward.ts";
import { exportSession } from "./session-export.ts";
import { MAX_QUERY, MIN_QUERY, searchFile } from "./transcript-search.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
/** One page of a log file: older than `before` (the newest when absent), or with `after` the oldest messages first and the cursor to the ones after them. */
const pageOf = (file: string, q: URLSearchParams, parser?: LineParser): Promise<{ entries: unknown[]; cursor?: number | null; next?: number | null }> => {
  const after = num(q.get("after"));
  return after !== undefined ? readForward(file, after, num(q.get("limit")), parser).then((p) => ({ ...p, cursor: after > 0 ? after : null })) : readPage(file, num(q.get("before")), num(q.get("limit")), parser);
};

const num = (v: string | null): number | undefined => (v !== null && /^\d+$/.test(v) ? Number(v) : undefined);

/**
 * A session and its sub-agents, each with the tokens it and everything below it used, and the model it ran on.
 * A sub-agent also gets a cost where one is known: allocated or priced, so flagged `costEst`. A session's own cost is left as recorded.
 */
const withUsage = <T extends { id: string; parent?: string; children?: T[] }>(s: T, usage: Map<string, SessionUsage>): T & { tokens: number; input: number; output: number; model?: string } => {
  const u = usage.get(s.id);
  const cost = s.parent && u?.cost ? { cost: u.cost, costEst: true, ...(u.costPartial ? { costPartial: true } : {}) } : {};
  return { ...s, tokens: u?.tokens ?? 0, input: u?.input ?? 0, output: u?.output ?? 0, ...(u?.model ? { model: u.model } : {}), ...cost, ...(s.children ? { children: s.children.map((c) => withUsage(c, usage)) } : {}) };
};

/** An omp session as the list shows it: its totals (sub-agents included) and its sub-agents, without file paths. */
const ompRow = ({ file, children, ...s }: SessionInfo, totals: ReturnType<typeof sessionTotals>, nested = false): Record<string, unknown> & { updated: number } => {
  // A session can have hundreds of sub-agents, so theirs carry only what the list shows.
  const row = nested ? { id: s.id, title: s.title, updated: s.updated, parent: s.parent } : s;
  return { ...row, ...totalsOfSession(totals, file), agent: "omp" as const, ...(children ? { children: children.map((c) => ompRow(c, totals, true)) } : {}) };
};

export async function handleSessions(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const path = url.pathname;
  if (req.method !== "GET") return null;
  const paneMatch = path.match(/^\/api\/panes\/([^/]+)\/session$/);
  const idMatch = path.match(/^\/api\/sessions\/([^/]+)$/);
  if (path !== "/api/sessions" && !paneMatch && !idMatch) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;

  if (path === "/api/sessions") {
    const limit = num(url.searchParams.get("limit")) ?? 60;
    // `limit` applies per agent so a busy omp history cannot push agy or Claude Code sessions out of the list.
    const only = url.searchParams.get("agent");
    const want = (a: string) => only === null || only === a;
    const [omp, agy, claude] = await Promise.all([
      want("omp") ? listOmpSessions(limit) : [],
      want("agy") ? listAgySessions(limit) : [],
      want("claude") ? listClaudeSessions(limit) : [],
    ]);
    // Costs come from omp's stats database: top it up in the background (throttled) for the next poll.
    if (omp.length) void refreshStats(0);
    const totals = omp.length ? sessionTotals() : new Map();
    const ompMapped = omp.map((s) => ompRow(s, totals));
    const agyUse = agy.length ? agyUsage() : new Map<string, SessionUsage>();
    const agyMapped = agy.map((s) => withUsage(s, agyUse));
    const claudeUse = claude.length ? await claudeUsage() : new Map<string, SessionUsage>();
    const claudeMapped = claude.map((s) => withUsage(s, claudeUse));
    const named = routineSessions();
    // `children=0`: the text client lists no sub-agents, and they are most of the body (up to 160 KB a row).
    // `children=titles`: the native app searches their titles, so each row keeps those and drops the rows.
    const kids = url.searchParams.get("children");
    const merged = [...ompMapped, ...agyMapped, ...claudeMapped]
      .map((s) => withRoutineName(s, named))
      .map((s) => ((kids === "0" || kids === "titles") && "children" in s ? { ...s, children: undefined, ...(kids === "titles" ? { subTitles: subTitles(s.children as never) } : {}) } : s))
      .sort((a, b) => b.updated - a.updated);
    return Response.json({ ok: true, sessions: merged });
  }

  if (paneMatch) {
    const paneId = decodeURIComponent(paneMatch[1]!);
    if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
    const panes = await listPanes();
    const pane = panes.find((p) => p.paneId === paneId);
    if (!pane) return fail(404, "Pane no longer exists.");

    // Try omp first.
    const target = (await resolveOmpTargets(panes)).get(paneId);
    if (target) {
      const info = await sessionForPane(pane, target);
      return info
        ? Response.json({ ok: true, id: info.id, project: info.project, agent: "omp" })
        : fail(404, "No session found.");
    }

    // Direct agent panes: match the agent process's directory to its newest session, falling back to pane.cwd.
    let sessions: { id: string; project: string; agent: string } | null;
    if (pane.command === "claude") {
      sessions = claudeSessForCwd(listClaudeSessions(200), await agentCwdForPane(pane, "claude"));
    } else {
      const agyList = listAgySessions(200, agyDir());
      const cwd = await agentCwdForPane(pane, "agy");
      sessions = agySessForCwd(agyList, cwd) ?? (cwd !== pane.cwd ? agySessForCwd(agyList, pane.cwd) : null);
    }
    return sessions
      ? Response.json({ ok: true, id: sessions.id, project: sessions.project, agent: sessions.agent })
      : fail(404, "This pane is not running omp, agy or Claude Code.");
  }

  // /api/sessions/:id — omp, then Claude Code, then agy.
  const rawId = decodeURIComponent(idMatch![1]!);
  if (url.searchParams.get("export") === "md") return (await exportSession(rawId, url)) ?? fail(404, "Session not found.");
  const query = url.searchParams.get("q")?.trim();
  if (query !== undefined && (query.length < MIN_QUERY || query.length > MAX_QUERY)) return fail(400, `Search for ${MIN_QUERY} to ${MAX_QUERY} characters.`);
  const before = num(url.searchParams.get("before"));
  const ompChild = resolveOmpChild(rawId);
  const ompFile = ompChild?.file ?? findSessionFile(rawId);
  if (ompFile && query) return Response.json({ ok: true, ...(await searchFile(ompFile, query, before)) });
  if (ompFile) {
    const head = await readHeader({ file: ompFile, mtime: 0, size: 0 });
    const page = await pageOf(ompFile, url.searchParams);
    void refreshStats(0);
    const all = sessionTotals();
    const own = totalsOfSession(all, ompFile);
    const totals: { cost: number; tokens: number; input: number; output: number; own?: number; subagents?: number } = { cost: own.cost, tokens: own.tokens, input: own.input, output: own.output };
    const info = { project: head?.project ?? "", cwd: head?.cwd ?? "" };
    const subs = ompSubagents(ompFile, ompChild?.uuid ?? rawId, ompChild?.segs);
    const flat = subs.map((s) => ompRow(subInfo(s, info), all, true));
    const children = nestSubs(flat as (typeof flat[number] & { id: string; parent?: string })[], rawId);
    if (children.length) {
      // Cost and tokens are cumulative down the tree, so what the sub-agents it spawned itself used comes off the total.
      const direct = subs.flatMap((s, i) => (s.parent === rawId ? [flat[i] as unknown as { tokens: number }] : []));
      const spent = direct.reduce((n, c) => n + c.tokens, 0);
      Object.assign(totals, { own: totals.tokens - spent, subagents: spent });
    }
    // A sub-agent is named by its file; its parent is the top-level session (titled by its header) or another sub-agent.
    const top = ompChild && ompChild.parent === ompChild.uuid ? findSessionFile(ompChild.uuid) : null;
    const parentTitle = top ? (await readHeader({ file: top, mtime: 0, size: 0 }))?.title ?? "" : (parseOmpChildId(ompChild?.parent ?? "")?.segs.pop() ?? "");
    const parent = ompChild ? { id: ompChild.parent, title: parentTitle } : undefined;
    return Response.json({ ok: true, agent: "omp", project: head?.project ?? "", title: ompChild?.name ?? head?.title ?? "", parent, children, totals, ...page });
  }

  const claude = findClaudeSession(rawId);
  if (claude && query) return Response.json({ ok: true, ...(await searchFile(claude.file, query, before, undefined, claudeLineParser(rawId))) });
  if (claude) {
    const page = await pageOf(claude.file, url.searchParams, claudeLineParser(rawId));
    const usage = await claudeUsage();
    const flat = claudeChildren(rawId);
    const children = nestSubs(flat, rawId).map((c) => withUsage(c, usage));
    const total = usage.get(rawId)?.tokens ?? 0;
    const subagents = flat.filter((c) => c.parent === rawId).reduce((n, c) => n + (usage.get(c.id)?.tokens ?? 0), 0);
    // Claude Code's cost is the session's own running total. `own` is the main thread alone.
    const totals = { cost: claude.cost, tokens: total, ...(flat.length ? { own: total - subagents, subagents } : {}) };
    const parent = claude.parent ? findClaudeSession(claude.parent) : null;
    return Response.json({ ok: true, agent: "claude", project: claude.project, title: claude.title, agentName: claude.agentName, parent: parent ? { id: parent.id, title: parent.title } : undefined, children, totals, ...page });
  }

  const agySession = findAgyConversation(rawId);
  if (!agySession) return fail(404, "Session not found.");
  if (query) return Response.json({ ok: true, ...(await agySearch(rawId, query, before, agyLineParser(rawId))) });
  const after = num(url.searchParams.get("after"));
  const page = after !== undefined
    ? { ...(await agyForward(rawId, after, num(url.searchParams.get("limit")) ?? 40, agyLineParser(rawId))), cursor: after > 0 ? after : null }
    : await agyPage(rawId, num(url.searchParams.get("before")), num(url.searchParams.get("limit")) ?? 40, agyLineParser(rawId));
  const usage = agyUsage();
  const children = agyChildren(rawId).map((c) => withUsage(c, usage));
  const total = usage.get(rawId)?.tokens ?? 0;
  // agy records no price. `own` is this conversation alone, `subagents` everything spawned below it.
  const totals = { cost: null, tokens: total, ...(children.length ? { own: agyOwnTokens().get(rawId) ?? 0, subagents: children.reduce((n, c) => n + c.tokens, 0) } : {}) };
  const parent = agySession.parent ? findAgyConversation(agySession.parent) : null;
  const parentOf = parent ? { id: parent.id, title: parent.title } : undefined;
  return Response.json({ ok: true, agent: "agy", project: agySession.project, title: agySession.title, agentName: agySession.agentName, parent: parentOf, children, totals, ...page });
}
