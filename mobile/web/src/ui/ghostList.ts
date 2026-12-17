/** Resolves to the whole text that continues `line`, or null. */
export type GhostSource = (line: string, signal: AbortSignal) => Promise<string | null>;

/** The first entry of a newest-first list that continues the line; a multi-line entry cannot sit in a one-line ghost. */
export const fromList = (list: readonly string[]): GhostSource => (line) =>
  Promise.resolve(list.find((t) => t.length > line.length && t.startsWith(line) && !t.includes("\n")) ?? null);
