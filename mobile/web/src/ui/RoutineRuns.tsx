import { useState } from "react";
import { post } from "../api.ts";
import { canRetry, canRun, failureText, runLine } from "../routineLogic.ts";
import type { RoutineRun } from "../types.ts";

function RunCard({ run, onStarted }: { run: RoutineRun; onStarted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const why = failureText(run);

  const start = async (action: "run" | "retry") => {
    setBusy(true);
    setError(null);
    try {
      await post(`/api/routines/${encodeURIComponent(run.routine)}/${action}`, {});
      // The engine takes a moment to write its first step; look again after it has.
      setTimeout(() => {
        onStarted();
        setBusy(false);
      }, 2_500);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="card">
      <div className="project">{run.routine}</div>
      <div className="sub">{runLine(run)}</div>
      {why && <pre className="prompt" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{why}</pre>}
      {error && <div className="error" role="alert">{error}</div>}
      {(canRun(run) || canRetry(run)) && (
        <div className="actions">
          {canRetry(run) && <button disabled={busy} onClick={() => void start("retry")} style={{ minHeight: 44 }}>Retry</button>}
          {canRun(run) && <button disabled={busy} onClick={() => void start("run")} style={{ minHeight: 44 }}>Run now</button>}
        </div>
      )}
    </div>
  );
}

export function RoutineRuns({ runs, onStarted }: { runs: RoutineRun[]; onStarted: () => void }) {
  if (runs.length === 0) return null;
  return (
    <>
      <div className="section-label">Routines</div>
      {runs.map((r) => <RunCard key={r.routine} run={r} onStarted={onStarted} />)}
    </>
  );
}
