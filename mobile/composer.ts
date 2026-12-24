// omp's composer sits between two horizontal rules above the status line. It holds
// either a draft or omp's predicted next message as ghost text, and a plain-text capture
// cannot tell them apart from agent output. Dropping it keeps a prediction out of the pane
// preview, the busy check and the question check.

const RULE = /^\s*[─━]{20,}\s*$/;
const MAX_COMPOSER_LINES = 12;

export function stripComposer(text: string): string {
  const lines = text.split("\n");
  const rules: number[] = [];
  lines.forEach((l, i) => {
    if (RULE.test(l)) rules.push(i);
  });
  if (rules.length < 2) return text;
  const top = rules[rules.length - 2]!;
  const bottom = rules[rules.length - 1]!;
  if (bottom - top < 2 || bottom - top > MAX_COMPOSER_LINES) return text;
  return [...lines.slice(0, top + 1), ...lines.slice(bottom)].join("\n");
}

/** What sits in the composer now, or null when the capture shows no composer (a shell prompt, an agent that draws none). */
export function composerText(text: string): string | null {
  const stripped = stripComposer(text);
  if (stripped === text) return null;
  const lines = text.split("\n");
  const rules: number[] = [];
  lines.forEach((l, i) => RULE.test(l) && rules.push(i));
  return lines.slice(rules[rules.length - 2]! + 1, rules[rules.length - 1]).join("\n");
}
