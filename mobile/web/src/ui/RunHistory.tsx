import { useState } from "react";
import { get } from "../api.ts";
import { failureText, resultTone, runLine } from "../routineLogic.ts";
import { type RunUsage, usageLine } from "../runUsage.ts";
import type { RoutineRun } from "../types.ts";
import { ResultText } from "./ResultText.tsx";
import { OutputText } from "./RichText.tsx";
import { StepList } from "./StepList.tsx";
import { StepOutputs } from "./StepOutputs.tsx";
import { StepSessions } from "./StepSessions.tsx";

/** The last few runs of a routine, loaded when opened; each one opens to its steps and what they printed. */
export function RunHistory({ routine }: { routine: string }) {
  const [runs, setRuns] = useState<(RoutineRun & { usage?: RunUsage | null })[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    if (!e.currentTarget.open) return;
    get<{ runs: (RoutineRun & { usage?: RunUsage | null })[] }>(`/api/routines/${encodeURIComponent(routine)}/runs`).then((r) => (setRuns(r.runs), setError(null)), (err: Error) => setError(err.message));
  };

  return (
    <details className="run-steps" onToggle={open}>
      <summary>History</summary>
      {error && <div className="error" role="alert">{error}</div>}
      {runs?.length === 0 && <div className="sub">No runs yet.</div>}
      {runs?.map((r) => (
        <details key={r.key} className="run-steps">
          <summary>{r.manual ? "manual · " : ""}{runLine(r)}{usageLine(r.usage) && <span className="sub" style={{ display: "block" }}>{usageLine(r.usage)}</span>}{r.result && <span className={`sub result-${resultTone(r.result)}`} style={{ display: "block" }}><ResultText routine={routine} text={r.result} /></span>}</summary>
          {failureText(r) && <OutputText text={failureText(r)!} />}
          <StepList steps={r.steps} />
          <StepOutputs routine={routine} runKey={r.key} />
          <StepSessions routine={routine} runKey={r.key} />
        </details>
      ))}
    </details>
  );
}
