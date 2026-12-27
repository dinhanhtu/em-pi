// Which model writes a routine: omp lists its hundreds of models as `provider/name`, and the box suggests the ones that
// match what is typed. The list is asked of omp once (routine-models.ts), so the suggestions include every plan the
// person has, Alibaba's Token Plan (qwen, glm, deepseek) among them.

/** omp's provider id for the Alibaba Token Plan, on stats, sessions and panes alike. */
export const ALIBABA = "alibaba-token-plan";

/** A model name the agents take on `--model` ("opus", "anthropic/claude-opus-5"); nothing that could read as another flag or a shell word. */
export const MODEL_RE = /^[A-Za-z0-9][\w./:@+-]{0,119}$/;

export const isModelName = (v: string): boolean => MODEL_RE.test(v);

/** Said where a name is typed, so a name the server would refuse with a 400 is never sent. */
export const MODEL_NAME_RULE = "A model name is one word: letters, digits, . / : @ _ + -";

/** "alibaba-token-plan/qwen4-max" reads "alibaba-token-plan"; a bare name like "opus" has no provider. */
export function providerOf(selector: string): string {
  const i = selector.indexOf("/");
  return i <= 0 ? "" : selector.slice(0, i);
}

/** The models whose whole selector contains `query`, in the order omp listed them; the shortest names first so "qwen" head lines qwen4-max before a dated variant. */
export function modelMatches(models: string[], query: string, limit = 20): string[] {
  const q = query.trim().toLowerCase();
  const hits = q ? models.filter((m) => m.toLowerCase().includes(q)) : models;
  return hits.slice(0, limit);
}

/** Providers worth a chip, the two the person picks most first, then by how many models each has. */
export function modelProviders(models: string[], max = 6): string[] {
  const counts = new Map<string, number>();
  for (const m of models) {
    const p = providerOf(m);
    if (p) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  const lead = ["alibaba-token-plan", "anthropic"].filter((p) => counts.has(p));
  return [...lead, ...[...counts.keys()].filter((p) => !lead.includes(p)).sort((a, b) => (counts.get(b)! - counts.get(a)!) || a.localeCompare(b))].slice(0, max);
}