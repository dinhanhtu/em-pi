import { useState } from "react";
import { get } from "../api.ts";
import { FLOW_MARK, flowNodes, hasOutput } from "../routineFlow.ts";
import type { KnownRoutine, RoutineRun } from "../types.ts";
import { OutputText } from "./RichText.tsx";
import type { StepOutput } from "./StepOutputs.tsx";

/** A routine's plan as a vertical chain of steps; with a run, each step shows how that run went (done, running now, failed, not reached), and a step that ran opens to what it printed. */
export function PlanFlow({ plan, run, running }: { plan: KnownRoutine["plan"]; run?: RoutineRun | null; running?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [printed, setPrinted] = useState<StepOutput[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fetched on every opening: a step still running prints more.
  const toggle = async (id: string) => {
    if (open === id || !run) return setOpen(null);
    setOpen(id);
    setError(null);
    try {
      setPrinted((await get<{ steps: StepOutput[] }>(`/api/routines/${encodeURIComponent(run.routine)}/output?key=${encodeURIComponent(run.key)}`)).steps);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <ol className="flow">
      {flowNodes(plan, run, running).map((n) => {
        const out = open === n.id ? printed?.find((s) => s.id === n.id) : undefined;
        return (
          <li key={n.key} className={`flow-node ${n.state || "none"}`} style={{ marginInlineStart: n.depth * 16 }}>
            <span className="flow-mark" aria-hidden="true">{FLOW_MARK[n.state]}</span>
            <div className="flow-body">
              <div><b>{n.id}</b> <span className="flow-kind">{n.kind}</span>{n.state && n.state !== "plan" && <span className="flow-state"> · {n.state === "todo" ? "not reached" : n.state}</span>}</div>
              {n.facts && <div className="sub">{n.facts}</div>}
              {n.what && <div className="flow-what">{n.what}</div>}
              {n.error && <div className="error">{n.error}</div>}
              {hasOutput(n.state) && <button className="flow-out" aria-expanded={open === n.id} onClick={() => void toggle(n.id)}>{open === n.id ? "Hide output" : "Output"}</button>}
              {open === n.id && error && <div className="error" role="alert">{error}</div>}
              {open === n.id && !error && printed && (out ? <OutputText text={out.text} /> : <div className="sub">This step printed nothing.</div>)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
