// A failed routine run that hit its agent's quota: the other agents the routine offers are the way on. As the phone's "Retry with …"
// buttons (AgentSwitch.tsx): `a` on the failed run lists them, Enter sets the routine's agent option and retries the failed step.

import { otherAgents, quotaHit } from "../web/src/routineAgents.ts";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";

export interface AgentSwitch {
  routine: string;
  current: string;
  others: string[];
  sel: number;
}

/** The choice for a failed run whose error names a quota, when its routine offers another agent; null otherwise. */
export function switchFor(run: RoutineRun | undefined, known: KnownRoutine[]): AgentSwitch | null {
  if (run?.status !== "failed" || !quotaHit(run.error)) return null;
  const alt = otherAgents(known.find((k) => k.name === run.routine)?.options);
  return alt ? { routine: run.routine, current: alt.current, others: alt.others, sel: 0 } : null;
}

export const switchLines = (s: AgentSwitch): string[] => [`${s.routine}: ${s.current} looks out of quota.`, "Run the failed step again with:", "", ...s.others.map((a, i) => `${i === s.sel ? "\u203a" : " "} ${a}`)];
