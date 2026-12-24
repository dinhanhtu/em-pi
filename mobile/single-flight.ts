/**
 * `load` wrapped so callers that arrive while it runs share that run instead of starting their own. Each run of the pane snapshot
 * reads every pane's screen through a process of its own; with several devices polling, a slow host made every poll start another
 * full run on top of the unfinished ones, until the server held hundreds of children and answered nothing.
 */
export function singleFlight<T>(load: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null;
  return () => (running ??= load().finally(() => (running = null)));
}

/** Runs `fn` now unless `limit` others are running through the same limiter; the rest wait their turn, in order. */
export function limiter(limit: number): <T>(fn: () => Promise<T>) => Promise<T> {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async (fn) => {
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve)); // the slot is handed over, not freed
    else active++;
    try {
      return await fn();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

/** `fn` over `items`, `limit` at a time; the results keep the order of `items`. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
