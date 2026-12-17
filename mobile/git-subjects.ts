// A repository's recent commit subjects, for the commit box's ghost text: read with git (no shell), kept briefly, never logged.

import { git } from "./git-run.ts";

const READ = 200;
const TTL_MS = 30_000;
const MAX_CACHED = 16;

/** Subjects of `git log --format=%s`, newest first, each kept once at its latest use. */
export function parseSubjects(out: string): string[] {
  const seen = new Set<string>();
  for (const line of out.split("\n")) {
    const subject = line.trim();
    if (subject) seen.add(subject);
  }
  return [...seen];
}

/** The subjects that continue `prefix` (case-sensitive); the prefix itself is not a suggestion. */
export function matchSubjects(subjects: readonly string[], prefix: string, limit: number): string[] {
  const hits: string[] = [];
  for (const s of subjects) {
    if (s.length > prefix.length && s.startsWith(prefix)) hits.push(s);
    if (hits.length >= limit) break;
  }
  return hits;
}

const cache = new Map<string, { at: number; subjects: string[] }>();

/** An empty list when git refuses (no commits yet, not a repository). */
export async function recentSubjects(root: string, now = Date.now()): Promise<string[]> {
  const hit = cache.get(root);
  if (hit && now - hit.at < TTL_MS) return hit.subjects;
  const r = await git(root, ["log", "--format=%s", "-n", String(READ)]);
  const subjects = r.ok ? parseSubjects(r.out) : [];
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
  cache.set(root, { at: now, subjects });
  return subjects;
}
