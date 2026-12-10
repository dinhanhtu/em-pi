import { useState } from "react";
import { get } from "../api.ts";
import { FLOW_MARK, flowNodes, hasOutput, sessionsFor } from "../routineFlow.ts";
import type { KnownRoutine, RoutineRun } from "../types.ts";
import { OutputText } from "./RichText.tsx";
import type { StepOutput } from "./StepOutputs.tsx";

/** A routine's plan as a vertical chain of steps; with a run, each step shows how that run went (done, running now, failed, not reached), and a step that ran opens to what it printed. */
export function PlanFlow({ plan, run, running }: { plan: KnownRoutine["plan"]; run?: RoutineRun | null; running?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const [printed, setPrinted] = useState<StepOutput[] | null>(null);
  const [sessions, setSessions] = useState<{ step: string; id: string }[]>([]);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetched on every opening: a step still running prints more.
  const toggle = async (key: string) => {
    if (open === key || !run) return setOpen(null);
    setOpen(key);
    setError(null);
    // The sessions are looked up once per card, and a miss is not an error: a step without an agent has none.
    if (!asked) {
      setAsked(true);
      get<{ sessions: { step: string; id: string }[] }>(`/api/routines/${encodeURIComponent(run.routine)}/sessions?key=${encodeURIComponent(run.key)}`).then((r) => setSessions(r.sessions), () => {});
    }
    try {
      setPrinted((await get<{ steps: StepOutput[] }>(`/api/routines/${encodeURIComponent(run.routine)}/output?key=${encodeURIComponent(run.key)}`)).steps);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <ol className="flow">
      {flowNodes(plan, run, running).map((n) => {
        const mine = open === n.key ? sessionsFor(n.ids, sessions) : [];
        const outs = open === n.key ? (printed ?? []).filter((s) => n.ids.includes(s.id)) : [];
        return (
          <li key={n.key} className={`flow-node ${n.state || "none"}`} style={{ marginInlineStart: n.depth * 16 }}>
            <span className="flow-mark" aria-hidden="true">{FLOW_MARK[n.state]}</span>
            <div className="flow-body">
              <div><b>{n.id}</b> <span className="flow-kind">{n.kind}</span>{n.state && n.state !== "plan" && <span className="flow-state"> · {n.state === "todo" ? "not reached" : n.state}</span>}</div>
              {n.facts && <div className="sub">{n.facts}</div>}
              {n.what && <div className="flow-what">{n.what}</div>}
              {n.error && <div className="error">{n.error}</div>}
              {hasOutput(n.state) && <button className="flow-out" aria-expanded={open === n.key} onClick={() => void toggle(n.key)}>{open === n.key ? "Hide output" : "Output"}</button>}
              {mine.length > 0 && <div className="actions">{mine.map((s) => <a key={s.id} className="chip-btn" href={`#/session/${encodeURIComponent(s.id)}`} style={{ minHeight: 44 }}>{mine.length > 1 ? `Open ${s.step}` : "Open session"}</a>)}</div>}
              {open === n.key && error && <div className="error" role="alert">{error}</div>}
              {open === n.key && !error && printed && (outs.length === 0 ? <div className="sub">This step printed nothing.</div> : outs.map((o) => <div key={o.id}>{outs.length > 1 && <div className="sub">{o.id}</div>}<OutputText text={o.text} /></div>))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
