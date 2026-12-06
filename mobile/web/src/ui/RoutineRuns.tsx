import { useState } from "react";
import { post } from "../api.ts";
import { canRetry, canRun, failureText, fileName, neverRun, runLine, scheduleLine } from "../routineLogic.ts";
import type { BadRoutineFile, KnownRoutine, RoutineRun } from "../types.ts";

function RunCard({ name, sub, run, onStarted }: { name: string; sub: string; run: RoutineRun | null; onStarted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const why = run ? failureText(run) : null;

  const start = async (action: "run" | "retry") => {
    setBusy(true);
    setError(null);
    try {
      await post(`/api/routines/${encodeURIComponent(name)}/${action}`, {});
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
      <div className="project">{name}</div>
      <div className="sub">{sub}</div>
      {why && <pre className="prompt" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{why}</pre>}
      {error && <div className="error" role="alert">{error}</div>}
      {(!run || canRun(run) || canRetry(run)) && (
        <div className="actions">
          {run && canRetry(run) && <button disabled={busy} onClick={() => void start("retry")} style={{ minHeight: 44 }}>Retry</button>}
          {(!run || canRun(run)) && <button disabled={busy} onClick={() => void start("run")} style={{ minHeight: 44 }}>Run now</button>}
        </div>
      )}
    </div>
  );
}

export function RoutineRuns({ runs, known, bad, onStarted }: { runs: RoutineRun[]; known: KnownRoutine[]; bad: BadRoutineFile[]; onStarted: () => void }) {
  const idle = neverRun(known, runs);
  if (runs.length === 0 && idle.length === 0 && bad.length === 0) return null;
  return (
    <>
      <div className="section-label">Routines</div>
      {bad.map((b) => <div key={b.file} className="error" role="alert">{fileName(b.file)}: {b.error}</div>)}
      {runs.map((r) => <RunCard key={r.routine} name={r.routine} sub={runLine(r)} run={r} onStarted={onStarted} />)}
      {idle.map((k) => <RunCard key={k.name} name={k.name} sub={`never run · ${scheduleLine(k)}`} run={null} onStarted={onStarted} />)}
    </>
  );
}
