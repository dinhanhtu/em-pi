// Search the words of many sessions at once: each newest session is searched with the same per-transcript search the
// session view uses, a few at a time, until all are done or the time budget is spent. What was left out is reported,
// so a result list never claims to be complete when it is not.

import { agyDir, listAgySessions } from "./agy-sessions.ts";
import { agyLineParser } from "./agy-transcript.ts";
import { agySearch } from "./agy-history.ts";
import { findClaudeSession, listClaudeSessions } from "./claude-sessions.ts";
import { claudeLineParser } from "./claude-transcript.ts";
import { listOmpSessions } from "./omp-subagents.ts";
import { searchFile, type Hit, type Hits } from "./transcript-search.ts";

export type Agent = "omp" | "agy" | "claude";

export interface Source {
  id: string;
  agent: Agent;
  project: string;
  title: string;
  updated: number;
  search: (query: string, max: number) => Promise<Hits>;
}

export interface SessionHits {
  id: string;
  agent: Agent;
  project: string;
  title: string;
  updated: number;
  hits: Hit[];
}

export interface Found {
  results: SessionHits[];
  searched: number; // sessions looked through
  total: number; // sessions there were
  partial: boolean; // the time ran out first
}

export interface Options {
  perSession?: number;
  budgetMs?: number;
  concurrency?: number;
  now?: () => number;
}

/** Searches `sources` (newest first) in order, `concurrency` at a time; a session that fails to read counts as searched with no hits. */
export async function searchSources(sources: Source[], query: string, opts: Options = {}): Promise<Found> {
  const { perSession = 2, budgetMs = 8000, concurrency = 4, now = Date.now } = opts;
  const stop = now() + budgetMs;
  const done: (SessionHits | null)[] = new Array(sources.length).fill(null);
  let next = 0;
  let searched = 0;
  const worker = async () => {
    while (next < sources.length && now() < stop) {
      const at = next++;
      const s = sources[at]!;
      const found = await s.search(query, perSession).catch(() => null);
      searched++;
      if (found?.hits.length) done[at] = { id: s.id, agent: s.agent, project: s.project, title: s.title, updated: s.updated, hits: found.hits.slice(0, perSession) };
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, sources.length) }, worker));
  return { results: done.filter((r): r is SessionHits => r !== null), searched, total: sources.length, partial: searched < sources.length };
}

/** The newest `perAgent` sessions of each agent, newest first. */
export async function allSources(perAgent: number, only: string | null): Promise<Source[]> {
  const want = (a: Agent) => only === null || only === a;
  const [omp, agy, claude] = await Promise.all([want("omp") ? listOmpSessions(perAgent) : [], want("agy") ? listAgySessions(perAgent) : [], want("claude") ? listClaudeSessions(perAgent) : []]);
  const sources: Source[] = [
    ...omp.map((s): Source => ({ id: s.id, agent: "omp", project: s.project, title: s.title, updated: s.updated, search: (q, max) => searchFile(s.file, q, undefined, max) })),
    ...agy.map((s): Source => ({ id: s.id, agent: "agy", project: s.project, title: s.title, updated: s.updated, search: (q, max) => agySearch(s.id, q, undefined, agyLineParser(s.id), agyDir(), max) })),
    ...claude.map((s): Source => ({
      id: s.id, agent: "claude", project: s.project, title: s.title, updated: s.updated,
      search: async (q, max) => {
        const file = findClaudeSession(s.id)?.file;
        return file ? searchFile(file, q, undefined, max, claudeLineParser(s.id)) : { hits: [], cursor: null, size: 0 };
      },
    })),
  ];
  return sources.sort((a, b) => b.updated - a.updated);
}
