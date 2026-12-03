// What a session (or sub-agent) used, as the lists show it: token counts include everything
// spawned below it, `model` is the one it ran on itself.

export interface SessionUsage {
  tokens: number; // input + output + cache
  input: number; // uncached prompt tokens
  output: number;
  model?: string;
}

/** The model most requests ran on; undefined when there were none. */
export function topModel(models: Iterable<string>): string | undefined {
  const count = new Map<string, number>();
  for (const m of models) if (m && m !== "unknown") count.set(m, (count.get(m) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
}
