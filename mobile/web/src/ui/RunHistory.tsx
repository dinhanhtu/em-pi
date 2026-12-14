import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { useStoredFlag } from "../hooks.ts";
import { breakNote, failureText, resultTone, runLine, type Schedule } from "../routineLogic.ts";
import { inheritedPick, type RunPart, rememberPick } from "../runPick.ts";
import { type RunUsage, usageLine } from "../runUsage.ts";
import type { KnownRoutine, RoutineRun } from "../types.ts";
import { ResultText } from "./ResultText.tsx";
import { OutputText } from "./RichText.tsx";
import { PlanFlow } from "./PlanFlow.tsx";
import { PlanTimeline } from "./PlanTimeline.tsx";
import { StepList } from "./StepList.tsx";
import { StepOutputs } from "./StepOutputs.tsx";
import { StepSessions } from "./StepSessions.tsx";

/** The last few runs of a routine, loaded when opened; the newest is already open (most History taps were followed by opening it) unless this phone remembers it closed; each one opens to its steps and what they printed, and, when the routine's plan is known, to the plan as a flow coloured by how that run went. */
export function RunHistory({ routine, plan, sched }: { routine: string; plan?: KnownRoutine["plan"]; sched?: Schedule }) {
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
      {runs?.map((r, i) => <RunRow key={r.key} routine={routine} plan={plan} r={r} first={i === 0} sched={sched} />)}
    </details>
  );
}

/** One run in the history: which runs were left open, and their Flow and Time, are remembered per run, so reading yesterday's run again does not mean tapping it back open; a run never touched on this phone still opens when it is the newest. */
function RunRow({ routine, plan, r, first, sched }: { routine: string; plan?: KnownRoutine["plan"]; r: RoutineRun & { usage?: RunUsage | null }; first: boolean; sched?: Schedule }) {
  const key = `em-pi.inbox.${routine}.run.${r.key}`;
  const brk = sched ? breakNote(r, sched) : null;
  const [open, setOpen] = useStoredFlag(`${key}.open`, first);
  const [flow, setFlow] = useStoredFlag(`${key}.flow`, inheritedPick(routine, "flow"));
  const [time, setTime] = useStoredFlag(`${key}.time`, inheritedPick(routine, "time"));
  // A details element also fires toggle when it mounts already open; only a change from what the row holds is a tap.
  const pick = (part: RunPart, was: boolean, now: boolean, set: (v: boolean) => void) => { if (now !== was) (set(now), rememberPick(routine, part, now)); };
  return (
    <details className="run-steps" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary data-track="History run">{r.manual ? "manual · " : ""}{runLine(r)}{usageLine(r.usage) && <span className="sub" style={{ display: "block" }}>{usageLine(r.usage)}</span>}{r.result && <span className={`sub result-${resultTone(r.result)}`} style={{ display: "block" }}><ResultText routine={routine} text={r.result} /></span>}</summary>
      {brk && <div className="live-note idle" role="status">{brk} Nothing to do until then; Stop run ends it.</div>}
      {failureText(r) && <OutputText text={failureText(r)!} />}
      <StepList steps={r.steps} />
      {plan && plan.length > 0 && <><details className="run-steps" open={flow} onToggle={(e) => pick("flow", flow, e.currentTarget.open, setFlow)}><summary>Flow</summary><PlanFlow plan={plan} run={r} /></details><details className="run-steps" open={time} onToggle={(e) => pick("time", time, e.currentTarget.open, setTime)}><summary>Time</summary><PlanTimeline plan={plan} run={r} /></details></>}
      <StepOutputs routine={routine} runKey={r.key} />
      <StepSessions routine={routine} runKey={r.key} />
    </details>
  );
}
