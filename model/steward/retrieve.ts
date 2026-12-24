// Finds the few catalog entries and docs a message is about, so the model reads three descriptions instead of four hundred
// and a new route needs a catalog line, not a retrain. BM25 over words; it does not know that "bảo mật" means "security",
// which is why the harness reports its recall separately from the model's accuracy.

import type { Entry } from "../catalog/entry.ts";

const STOP = new Set(["the", "a", "an", "of", "to", "and", "or", "in", "on", "for", "is", "it", "this", "that", "with", "me", "my", "please", "can", "you", "i"]);
export const tokens = (s: string): string[] =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOP.has(t));

export interface Index {
  entries: Entry[];
  docs: string[][];
  df: Map<string, number>;
  avg: number;
}

export function indexOf(entries: Entry[]): Index {
  // The id counts: "security-scan" and "pause" are the words a person uses for what the entry does.
  const docs = entries.map((e) => [...tokens(e.id), ...tokens(e.id), ...tokens(e.desc)]);
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  return { entries, docs, df, avg: docs.reduce((n, d) => n + d.length, 0) / Math.max(1, docs.length) };
}

const K1 = 1.4;
const B = 0.75;

export function retrieve(ix: Index, message: string, n = 3): Entry[] {
  const q = [...new Set(tokens(message))];
  const scored = ix.entries.map((e, i) => {
    const d = ix.docs[i]!;
    let score = 0;
    for (const t of q) {
      const f = d.filter((x) => x === t).length;
      if (f === 0) continue;
      const idf = Math.log(1 + (ix.entries.length - (ix.df.get(t) ?? 0) + 0.5) / ((ix.df.get(t) ?? 0) + 0.5));
      score += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.length) / ix.avg));
    }
    return { e, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id)).slice(0, n).map((s) => s.e);
}
