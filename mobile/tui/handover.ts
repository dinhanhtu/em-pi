// Hand a session over to another agent from its transcript: the phone's HandoverBar sits on every transcript, including the one an
// open pane opens on (`T`), so `h` there does the same, `H` for the second target of a claude session. The new agent starts in a
// tmux window on the server, so a rex `rx:` pane can be handed over although it has no terminal of its own.

import { HANDOVER_TO } from "../web/src/logic.ts";

/** The agent to continue in (`which` 0 or 1), or why the session cannot be handed over. */
export function handoverTarget(agent: string | null, which: 0 | 1): { to: "omp" | "agy" } | { refuse: string } {
  const to = agent ? HANDOVER_TO[agent]?.[which] : undefined;
  if (to) return { to };
  return { refuse: agent && HANDOVER_TO[agent] ? `${agent} has only one agent to hand over to: h.` : "Only an omp, agy or claude session can be handed over." };
}

export const handoverAsk = (title: string, to: string): string => `Hand "${title}" over to ${to}? (y/n)`;
