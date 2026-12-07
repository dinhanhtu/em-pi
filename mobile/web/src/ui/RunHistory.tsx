import { useState } from "react";
import { get } from "../api.ts";
import { failureText, runLine, stepLine } from "../routineLogic.ts";
import type { RoutineRun } from "../types.ts";
import { StepOutputs } from "./StepOutputs.tsx";
import { StepSessions } from "./StepSessions.tsx";

/** The last few runs of a routine, loaded when opened; each one opens to its steps and what they printed. */
export function RunHistory({ routine }: { routine: string }) {
  const [runs, setRuns] = useState<RoutineRun[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!e.currentTarget.open) return;
    get<{ runs: RoutineRun[] }>(`/api/routines/${encodeURIComponent(routine)}/runs`).then((r) => (setRuns(r.runs), setError(null)), (err: Error) => setError(err.message));
  };

  return (
    <details className="run-steps" onToggle={open}>
      <summary>History</summary>
      {error && <div className="error" role="alert">{error}</div>}
      {runs?.length === 0 && <div className="sub">No runs yet.</div>}
      {runs?.map((r) => (
        <details key={r.key} className="run-steps">
          <summary>{r.manual ? "manual · " : ""}{runLine(r)}</summary>
          {failureText(r) && <pre className="prompt" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{failureText(r)}</pre>}
          <ul>{r.steps.map((s) => <li key={s.id} className={s.status === "failed" ? "error" : undefined}>{stepLine(s)}</li>)}</ul>
          <StepOutputs routine={routine} runKey={r.key} />
          <StepSessions routine={routine} runKey={r.key} />
        </details>
      ))}
    </details>
  );
}
