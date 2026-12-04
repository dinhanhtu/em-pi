/** Where `query` (any case) occurs in `text`, as [start, end) pairs. Empty for a blank query. */
export function matchOffsets(text: string, query: string): [number, number][] {
  const q = query.trim().toLowerCase();
  const lower = text.toLowerCase();
  // A few letters change length when lower-cased; offsets from the lower-cased copy would then not fit `text`.
  if (!q || lower.length !== text.length) return [];
  const out: [number, number][] = [];
  for (let i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, i + q.length)) out.push([i, i + q.length]);
  return out;
}
