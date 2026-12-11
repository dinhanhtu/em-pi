import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { useStoredFlag } from "../hooks.ts";
import { failureText, resultTone, runLine } from "../routineLogic.ts";
import { type RunUsage, usageLine } from "../runUsage.ts";
import type { KnownRoutine, RoutineRun } from "../types.ts";
import { ResultText } from "./ResultText.tsx";
import { OutputText } from "./RichText.tsx";
import { PlanFlow } from "./PlanFlow.tsx";
import { PlanTimeline } from "./PlanTimeline.tsx";
import { StepList } from "./StepList.tsx";
import { StepOutputs } from "./StepOutputs.tsx";
import { StepSessions } from "./StepSessions.tsx";

/** The last few runs of a routine, loaded when opened; the newest is already open (most History taps were followed by opening it); each one opens to its steps and what they printed, and, when the routine's plan is known, to the plan as a flow coloured by how that run went. */
export function RunHistory({ routine, plan }: { routine: string; plan?: KnownRoutine["plan"] }) {
  const [runs, setRuns] = useState<(RoutineRun & { usage?: RunUsage | null })[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [held, setHeld] = useStoredFlag(`em-pi.inbox.${routine}.history`, false);

  const load = () => {
    if (runs || error) return;
    get<{ runs: (RoutineRun & { usage?: RunUsage | null })[] }>(`/api/routines/${encodeURIComponent(routine)}/runs`).then((r) => (setRuns(r.runs), setError(null)), (err: Error) => setError(err.message));
  };
  // A history left open is fetched at once, not on the toggle that already happened.
  useEffect(() => {
    if (held) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <details className="run-steps" open={held} onToggle={(e) => (setHeld(e.currentTarget.open), e.currentTarget.open && load())}>
      <summary>History</summary>
      {error && <div className="error" role="alert">{error}</div>}
      {runs?.length === 0 && <div className="sub">No runs yet.</div>}
      {runs?.map((r, i) => (
        <details key={r.key} className="run-steps" open={i === 0}>
          <summary data-track="History run">{r.manual ? "manual · " : ""}{runLine(r)}{usageLine(r.usage) && <span className="sub" style={{ display: "block" }}>{usageLine(r.usage)}</span>}{r.result && <span className={`sub result-${resultTone(r.result)}`} style={{ display: "block" }}><ResultText routine={routine} text={r.result} /></span>}</summary>
          {failureText(r) && <OutputText text={failureText(r)!} />}
          <StepList steps={r.steps} />
          {plan && plan.length > 0 && <><details className="run-steps"><summary>Flow</summary><PlanFlow plan={plan} run={r} /></details><details className="run-steps"><summary>Time</summary><PlanTimeline plan={plan} run={r} /></details></>}
          <StepOutputs routine={routine} runKey={r.key} />
          <StepSessions routine={routine} runKey={r.key} />
        </details>
      ))}
    </details>
  );
}
