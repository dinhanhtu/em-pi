// What a context compaction cost and bought, read off what each agent already writes: omp and Claude Code put a line in
// the session file, agy only shows its fill percentage on every render, so a drop there is the compaction.

import { basename } from "node:path";

export interface CompactionEvent {
  id: string; // unique across agents, so a re-read never counts one twice
  ts: number;
  agent: "omp" | "claude" | "agy";
  kind: string; // how it was done: omp's method, Claude's trigger, agy's inferred drop
  project: string;
  session: string; // what the gap to the previous compaction is measured within
  before: number; // context tokens when it started
  after: number; // and when it finished
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** One omp session line, or null when it is not a compaction with both token counts. */
export function parseOmpLine(line: string, session: string, project: string): CompactionEvent | null {
  if (!line.includes('"type":"compaction"')) return null;
  try {
    const o = JSON.parse(line) as { type?: string; id?: string; timestamp?: string; tokensBefore?: unknown; tokensAfter?: unknown; method?: string };
    const before = num(o.tokensBefore);
    const after = num(o.tokensAfter);
    const ts = o.timestamp ? Date.parse(o.timestamp) : NaN;
    if (o.type !== "compaction" || !o.id || before === null || before === 0 || after === null || !Number.isFinite(ts)) return null;
    return { id: `omp:${session}:${o.id}`, ts, agent: "omp", kind: o.method ?? "unknown", project, session, before, after };
  } catch {
    return null;
  }
}

/** One Claude Code line, or null when it is not a compact boundary carrying both token counts. */
export function parseClaudeLine(line: string, session: string): CompactionEvent | null {
  if (!line.includes('"compact_boundary"')) return null;
  try {
    const o = JSON.parse(line) as { type?: string; subtype?: string; uuid?: string; timestamp?: string; cwd?: string; compactMetadata?: { trigger?: string; preTokens?: unknown; postTokens?: unknown } };
    const m = o.compactMetadata;
    const before = num(m?.preTokens);
    const after = num(m?.postTokens);
    const ts = o.timestamp ? Date.parse(o.timestamp) : NaN;
    if (o.subtype !== "compact_boundary" || !o.uuid || before === null || before === 0 || after === null || !Number.isFinite(ts)) return null;
    return { id: `claude:${o.uuid}`, ts, agent: "claude", kind: m?.trigger ?? "unknown", project: o.cwd ? basename(o.cwd) : "claude", session, before, after };
  } catch {
    return null;
  }
}

// A compaction leaves its summary behind (the drops seen ended at 7-10%); a fall to 0 is a new conversation or a clear.
const AGY_MIN_DROP = 10;
const AGY_MAX_GAP_MS = 60_000;

/** The ledger's lines in time order to compactions: a drop of 10+ points that does not reach 0, seen on the next render. */
export function agyCompactions(lines: Iterable<string>): CompactionEvent[] {
  const last = new Map<string, { pct: number; ts: number }>();
  const out: CompactionEvent[] = [];
  for (const line of lines) {
    if (!line.startsWith("{")) continue;
    let r: { ts?: unknown; workspace?: unknown; used_percentage?: unknown; window?: unknown };
    try {
      r = JSON.parse(line) as typeof r;
    } catch {
      continue;
    }
    const ts = num(r.ts);
    const pct = num(r.used_percentage);
    const window = num(r.window); // 0 while agy is still signing in, when the percentage means nothing
    if (ts === null || pct === null || !window || typeof r.workspace !== "string") continue;
    const prev = last.get(r.workspace);
    last.set(r.workspace, { pct, ts });
    if (!prev || prev.pct - pct < AGY_MIN_DROP || pct <= 0 || ts - prev.ts > AGY_MAX_GAP_MS) continue;
    out.push({ id: `agy:${r.workspace}:${ts}`, ts, agent: "agy", kind: "inferred", project: basename(r.workspace), session: r.workspace, before: Math.round((prev.pct / 100) * window), after: Math.round((pct / 100) * window) });
  }
  return out;
}

export interface KindSummary {
  agent: CompactionEvent["agent"];
  kind: string;
  count: number;
  freedPct: number; // the middle compaction's share of its context that it freed
  noGain: number; // compactions that ended no smaller than they began
  medianGapMin: number | null; // minutes until the same session compacted again: short means the room filled straight back up
  freed: number; // tokens, summed
}

export interface RecentCompaction extends CompactionEvent {
  gapMin: number | null;
}

export interface CompactionSummary {
  days: number;
  total: number;
  kinds: KindSummary[];
  recent: RecentCompaction[];
}

const median = (xs: number[]): number | null => {
  if (xs.length === 0) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

/** Events inside the last `days` days, grouped by how they were done. The gap looks back past the window, so the first one in it is still measured. */
export function summarize(events: CompactionEvent[], days: number, now = Date.now()): CompactionSummary {
  const sorted = [...events].sort((a, b) => a.ts - b.ts);
  const since = now - days * 86_400_000;
  const prevTs = new Map<string, number>();
  const inRange: RecentCompaction[] = [];
  for (const e of sorted) {
    const prev = prevTs.get(`${e.agent}:${e.session}`);
    prevTs.set(`${e.agent}:${e.session}`, e.ts);
    if (e.ts >= since) inRange.push({ ...e, gapMin: prev === undefined ? null : Math.round((e.ts - prev) / 60_000) });
  }
  const groups = new Map<string, RecentCompaction[]>();
  for (const e of inRange) {
    const key = `${e.agent}\n${e.kind}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const kinds = [...groups.values()]
    .map((g): KindSummary => ({
      agent: g[0]!.agent,
      kind: g[0]!.kind,
      count: g.length,
      freedPct: Math.round(100 * (median(g.map((e) => (e.before - e.after) / e.before)) ?? 0)),
      noGain: g.filter((e) => e.after >= e.before).length,
      medianGapMin: median(g.flatMap((e) => (e.gapMin === null ? [] : [e.gapMin]))),
      freed: g.reduce((n, e) => n + (e.before - e.after), 0),
    }))
    .sort((a, b) => b.count - a.count);
  return { days, total: inRange.length, kinds, recent: inRange.slice(-8).reverse() };
}
