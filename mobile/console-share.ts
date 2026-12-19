// A link to one finished run's output that works without signing in, for a person who has no access to the dashboard.
// GET /s/<token> -> the output as plain text, until it expires or is revoked. The link holds a copy taken when it was made,
// so later changes to the run (removal, Clear log) neither widen nor shorten what the link shows. Links are in memory only.

import { type Run, plainOutput } from "./console-runs.ts";

export const SHARE_TTL_MS = 60 * 60_000;
const MAX_LINKS = 20;

export interface ShareLink { token: string; runId: string; cwd: string; name: string; text: string; expires: number }

const links = new Map<string, ShareLink>();

const prune = (now: number) => {
  for (const [t, l] of links) if (l.expires <= now) links.delete(t);
};

/** Makes the run's link, replacing any it had. The oldest link goes when too many are live. */
export function createLink(run: Run, name: string, now = Date.now()): ShareLink {
  prune(now);
  revokeLinks(run.cwd, run.id);
  while (links.size >= MAX_LINKS) links.delete(links.keys().next().value as string);
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = Buffer.from(bytes).toString("base64url");
  const link: ShareLink = { token, runId: run.id, cwd: run.cwd, name, text: plainOutput(run), expires: now + SHARE_TTL_MS };
  links.set(token, link);
  return link;
}

export function linkFor(cwd: string, runId: string, now = Date.now()): { token: string; expires: number } | null {
  prune(now);
  for (const l of links.values()) if (l.cwd === cwd && l.runId === runId) return { token: l.token, expires: l.expires };
  return null;
}

export function revokeLinks(cwd: string, runId: string): number {
  let n = 0;
  for (const [t, l] of links) if (l.cwd === cwd && l.runId === runId) n += links.delete(t) ? 1 : 0;
  return n;
}

const headers = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex",
  "referrer-policy": "no-referrer",
};

/** The public read route. Plain text only, so nothing in the output can run as a page. */
export function handleShare(req: Request, url: URL, now = Date.now()): Response | null {
  const m = url.pathname.match(/^\/s\/([A-Za-z0-9_-]{20,64})$/);
  if (!m || (req.method !== "GET" && req.method !== "HEAD")) return null;
  prune(now);
  const link = links.get(m[1]!);
  if (!link) return new Response("This link has expired or was revoked.\n", { status: 404, headers });
  return new Response(req.method === "HEAD" ? null : link.text, { headers: { ...headers, "content-disposition": `inline; filename="${link.name}"` } });
}
