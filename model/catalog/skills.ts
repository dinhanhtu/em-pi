// Skills from the `name` and `description` lines of each SKILL.md. The model only has to pick one; the agent that is sent
// the message loads the skill itself.

import { tidy, type Entry } from "./entry.ts";

/** The key's value, with surrounding quotes dropped and indented continuation lines joined on. */
function value(front: string, key: string): string {
  const lines = front.split("\n");
  const at = lines.findIndex((l) => l.startsWith(`${key}:`));
  if (at < 0) return "";
  let v = lines[at]!.slice(key.length + 1).trim();
  for (let i = at + 1; i < lines.length && /^\s+\S/.test(lines[i]!); i++) v += ` ${lines[i]!.trim()}`;
  if (/^[>|][+-]?$/.test(v.split(" ")[0] ?? "")) v = v.replace(/^[>|][+-]?\s*/, "");
  return v.replace(/^(["'])(.*)\1$/s, "$2");
}

export function parseSkill(text: string, source: string): Entry | null {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!m) return null;
  const name = value(m[1]!, "name");
  const desc = tidy(value(m[1]!, "description"));
  if (!name || !desc) return null;
  return { id: `skill ${name}`, kind: "skill", desc, args: [], danger: "safe", source };
}
