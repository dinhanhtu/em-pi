// Finds what a run's result line names that GitHub can show: the commit it starts with and the CI run it ends with.

export type ResultPart = { text: string; href?: string };

/** Splits a result into text and link parts. The hash is only taken at the start of the line, where the commit step prints it, so a
 * run number or a word that happens to be hex is never taken for one. Without a remote nothing is linked. */
export function resultParts(text: string, remote: string | null): ResultPart[] {
  if (!remote) return [{ text }];
  const cuts: { from: number; to: number; href: string }[] = [];
  // A GitLab page has its own commit path, and the "(run N)" the commit step prints is a GitHub Actions run.
  const gitlab = remote.startsWith("https://gitlab.");
  const hash = /^[0-9a-f]{7,40}(?![\w])/.exec(text);
  if (hash) cuts.push({ from: 0, to: hash[0].length, href: `${remote}${gitlab ? "/-" : ""}/commit/${hash[0]}` });
  const run = gitlab ? null : /\(run (\d+)\)/.exec(text);
  if (run) cuts.push({ from: run.index + 5, to: run.index + 5 + run[1]!.length, href: `${remote}/actions/runs/${run[1]}` });
  const parts: ResultPart[] = [];
  let at = 0;
  for (const c of cuts) {
    if (c.from > at) parts.push({ text: text.slice(at, c.from) });
    parts.push({ text: text.slice(c.from, c.to), href: c.href });
    at = c.to;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts.length > 0 ? parts : [{ text }];
}

export const namesLinks = (text: string): boolean => /^[0-9a-f]{7,40}(?![\w])/.test(text) || /\(run \d+\)/.test(text);
