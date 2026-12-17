/** Resolves to the whole text that continues `line`, or null. */
export type GhostSource = (line: string, signal: AbortSignal) => Promise<string | null>;

/**
 * Lists tried in order (recent queries, then names already on screen): the first entry that continues the line wins.
 * Case is ignored, so `rea` completes to `README.md`; the caller accepts by replacing what was typed with the candidate.
 */
export const fromLists = (lists: readonly (readonly string[])[]): GhostSource => (line) => {
  const q = line.toLowerCase();
  for (const list of lists) {
    const hit = list.find((t) => t.length > line.length && t.toLowerCase().startsWith(q) && !t.includes("\n"));
    if (hit !== undefined) return Promise.resolve(hit);
  }
  return Promise.resolve(null);
};

/** Paths as candidates: each path, then its file name, once each, so `App` and `src/ui/App` both complete. */
export function pathCandidates(paths: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const p of paths) {
    seen.add(p);
    seen.add(p.slice(p.lastIndexOf("/") + 1));
  }
  return [...seen].filter((t) => t !== "");
}

/** The first entry of a newest-first list that continues the line; a multi-line entry cannot sit in a one-line ghost. */
export const fromList = (list: readonly string[]): GhostSource => (line) =>
  Promise.resolve(list.find((t) => t.length > line.length && t.startsWith(line) && !t.includes("\n")) ?? null);

/** The folder part of slash-separated names, `feature/` and `feature/auth/`, once each: what a new branch name usually starts with. */
export function namePrefixes(names: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const n of names) for (let at = n.indexOf("/"); at !== -1; at = n.indexOf("/", at + 1)) seen.add(n.slice(0, at + 1));
  return [...seen];
}
