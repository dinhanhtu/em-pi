import { useState } from "react";
import { post } from "../api.ts";
import { otherAgents, quotaHit } from "../routineAgents.ts";
import type { RoutineOption } from "../types.ts";

/** A failed run that ran into its agent's quota: one tap picks another agent the routine offers and runs the failed step again. */
export function AgentSwitch({ name, why, options, onDone }: { name: string; why: string | null; options: RoutineOption[] | undefined; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alt = quotaHit(why) ? otherAgents(options) : null;
  if (!alt) return null;
  const go = async (agent: string) => {
    setBusy(agent);
    setError(null);
    try {
      const base = `/api/routines/${encodeURIComponent(name)}`;
      await post(`${base}/option`, { key: "agent", value: agent });
      await post(`${base}/retry`, {});
      setTimeout(onDone, 2_500);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  };
  return (
    <div className="live-note idle" role="status">
      <div>{alt.current} looks out of quota. Run it again with another agent:</div>
      <div className="actions">
        {alt.others.map((a) => <button key={a} disabled={busy !== null} onClick={() => void go(a)} style={{ minHeight: 44 }}>{busy === a ? "Starting…" : `Retry with ${a}`}</button>)}
      </div>
      {error && <div className="error" role="alert">{error}</div>}
    </div>
  );
}
