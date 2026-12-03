// What each model costs per token, learned from omp's own stats database: omp prices every
// request it makes, so the rate it paid for a model prices the same model's requests made
// elsewhere (agy). Models omp never ran, or ran free, have no rate and so no estimate.

import { statsAvailable, openStats, statsDbPath } from "./stats.ts";

const TTL_MS = 5 * 60_000;
export interface Rates {
  input: number; // USD per uncached input token
  output: number;
  cacheRead: number;
}

/** "Claude Opus 4.6 (Thinking)", "global.anthropic.claude-opus-4-6-v1" and "claude-opus-4-6" are one model. */
export const modelKey = (m: string): string =>
  m
    .toLowerCase()
    .replace(/\(.*?\)/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/^.*?(?=claude|gemini)/, "")
    .replace(/\./g, "-")
    .replace(/-thinking$/, "")
    .replace(/-v\d+(:\d+)?$/, "");

let cached: { at: number; file: string; rates: Map<string, Rates> } | null = null;

export function modelRates(file = statsDbPath(), now = Date.now()): Map<string, Rates> {
  if (cached && cached.file === file && now - cached.at < TTL_MS) return cached.rates;
  const sums = new Map<string, { ci: number; ti: number; co: number; to: number; cr: number; tr: number }>();
  if (statsAvailable(file)) {
    try {
      const rows = openStats(file)
        .query("SELECT model, sum(cost_input) AS ci, sum(input_tokens) AS ti, sum(cost_output) AS co, sum(output_tokens) AS tout, sum(cost_cache_read) AS cr, sum(cache_read_tokens) AS tr FROM messages GROUP BY model")
        .all() as { model: string; ci: number; ti: number; co: number; tout: number; cr: number; tr: number }[];
      for (const r of rows) {
        const key = modelKey(r.model);
        const s = sums.get(key) ?? { ci: 0, ti: 0, co: 0, to: 0, cr: 0, tr: 0 };
        sums.set(key, { ci: s.ci + r.ci, ti: s.ti + r.ti, co: s.co + r.co, to: s.to + r.tout, cr: s.cr + r.cr, tr: s.tr + r.tr });
      }
    } catch {
      // A database mid-sync or from before omp recorded cost parts: no rates, so no estimates.
    }
  }
  const rates = new Map<string, Rates>();
  for (const [key, s] of sums) {
    if (s.ti <= 0 || s.to <= 0 || s.ci <= 0 || s.co <= 0) continue; // never priced, or run free
    const input = s.ci / s.ti;
    rates.set(key, { input, output: s.co / s.to, cacheRead: s.tr > 0 && s.cr > 0 ? s.cr / s.tr : input * 0.1 });
  }
  cached = { at: now, file, rates };
  return rates;
}

/** USD for one request, or undefined when the model has no rate. */
export function requestCost(rates: Map<string, Rates>, model: string, r: { input: number; output: number; cacheRead: number }): number | undefined {
  const p = rates.get(modelKey(model));
  return p && r.input * p.input + r.output * p.output + r.cacheRead * p.cacheRead;
}
