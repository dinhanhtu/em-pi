// GET /api/search?q=<words>[&agent=omp|agy|claude]: the newest sessions of every agent searched for the words
// ({results: [{id, agent, project, title, updated, hits}], searched, total, partial}). Needs the write token, like every transcript.

import { requireWrite } from "./auth.ts";
import { allSources, searchSources } from "./search-all.ts";
import { MAX_QUERY, MIN_QUERY } from "./transcript-search.ts";

const PER_AGENT = 40;

export async function handleSearch(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/search" || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const query = (url.searchParams.get("q") ?? "").trim();
  if (query.length < MIN_QUERY || query.length > MAX_QUERY) return Response.json({ ok: false, error: `Search for ${MIN_QUERY} to ${MAX_QUERY} characters.` }, { status: 400 });
  const agent = url.searchParams.get("agent");
  return Response.json({ ok: true, ...(await searchSources(await allSources(PER_AGENT, agent), query)) });
}
