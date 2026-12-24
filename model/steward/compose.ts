// The text that reaches the agent is the person's own words, minus the words that only addressed the steward, plus, when a
// skill was chosen, one fixed sentence. The model only counts words and picks a skill, so it cannot garble or embellish what
// the person asked for.

import { MAX_LINE_CHARS } from "../../mobile/agents.ts";

/** The message after its first `skip` words; null when that would leave nothing to send. */
export function instruction(message: string, skip: number): string | null {
  const words = message.trim().split(/\s+/).filter(Boolean);
  return skip < words.length ? words.slice(skip).join(" ") : null;
}

export function compose(message: string, skill: string | null, skip = 0): string | null {
  const said = instruction(message, skip);
  if (said === null) return null;
  const hint = skill ? ` (use the ${skill} skill)` : "";
  // Cut the person's words, not the hint: a cut hint would name a skill that does not exist.
  return `${said.slice(0, MAX_LINE_CHARS - hint.length)}${hint}`;
}
