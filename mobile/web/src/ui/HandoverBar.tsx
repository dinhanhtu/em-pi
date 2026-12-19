import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { go, paneHash } from "../router.ts";

const OTHERS: Record<string, ("omp" | "agy")[]> = { omp: ["agy"], agy: ["omp"], claude: ["omp", "agy"] };

/**
 * Continues this session in another agent, in a new tmux window in the same folder, and opens that pane here. The other agent
 * is given the newest part of this conversation to read, so it picks up from the last request; this session stays as it is and
 * can be handed back the same way. A first tap only asks, a second does it.
 */
export function HandoverBar({ id, agent, onError }: { id: string; agent: string; onError: (message: string | null) => void }) {
  const [state, setState] = useState<{ to: string; step: "ask" | "busy" } | null>(null);
  const [listed, setListed] = useState(false);
  useEffect(() => {
    if (state?.step !== "ask") return;
    const t = setTimeout(() => setState(null), 4000);
    return () => clearTimeout(t);
  }, [state]);
  const targets = OTHERS[agent] ?? [];
  if (targets.length === 0) return null;

  const press = async (to: string) => {
    if (state?.to !== to) return setState({ to, step: "ask" });
    setState({ to, step: "busy" });
    onError(null);
    try {
      const r = await post<{ paneId: string }>(`/api/sessions/${encodeURIComponent(id)}/handover`, { to });
      go(paneHash(r.paneId));
    } catch (err) {
      onError((err as Error).message);
      setState(null);
    }
  };

  // Several agents to hand over to: shut it is one chip, a tap lists them, and the second tap on one does it.
  const folded = targets.length > 1 && !listed && state === null;
  return (
    <div className="toolbar chips" role="group" aria-label="Continue in another agent">
      {folded && <button className="chip-btn" aria-expanded={false} onClick={() => setListed(true)}>Continue in {"\u25be"}</button>}
      {!folded && targets.map((to) => (
        <button key={to} className="chip-btn" aria-pressed={state?.to === to} disabled={state?.step === "busy"} onClick={() => void press(to)}>
          {state?.to !== to ? `Continue in ${to}` : state.step === "ask" ? `Hand over to ${to}?` : "Starting…"}
        </button>
      ))}
      {!folded && targets.length > 1 && state === null && <button className="chip-btn" aria-label="Hide the list" onClick={() => setListed(false)}>{"\u00d7"}</button>}
    </div>
  );
}
