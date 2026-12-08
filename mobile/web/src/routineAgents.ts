// When a routine's agent has run out of quota, the other agents the routine can use are the way on.

import type { RoutineOption } from "./types.ts";

/** An error that says the agent's quota, plan or rate limit is the reason, not the routine. */
export const quotaHit = (error: string | null | undefined): boolean =>
  !!error && /\bquota\b|rate.?limit|usage limit|limit (?:reached|exceeded)|exceeded (?:your |the )?(?:limit|plan|quota)|upgrade your (?:plan|subscription)|too many requests|\b429\b|credit balance|out of credits/i.test(error);

/** The routine's own choice of agent and the other agents it offers, or null when it offers none. */
export function otherAgents(options: RoutineOption[] | undefined): { current: string; others: string[] } | null {
  const o = options?.find((x) => x.key === "agent");
  if (!o) return null;
  const others = o.choices.filter((c) => c !== o.value);
  return others.length ? { current: o.value, others } : null;
}
