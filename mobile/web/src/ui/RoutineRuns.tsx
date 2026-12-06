import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { canRetry, canRun, canStop, failureText, fileName, holdLine, loopLine, neverRun, nextLine, runLabel, runLine, scheduleLine, stepLine, stopLabel } from "../routineLogic.ts";
import type { BadRoutineFile, KnownRoutine, RoutineRun } from "../types.ts";

function RunCard({ name, sub, run, paused, next, loop, onStarted }: { name: string; sub: string; run: RoutineRun | null; paused: { until: string | null } | null; next: string | null; loop: KnownRoutine["loop"]; onStarted: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<"run" | "stop" | null>(null);
  const why = run ? failureText(run) : null;

  // A routine can post to Jira or send mail, and stopping kills its running command, so a stray tap must not do either: the first tap
  // asks, a second within 4 s acts.
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => setAsking(null), 4_000);
    return () => clearTimeout(t);
  }, [asking]);

  const start = async (action: "run" | "retry" | "stop" | "pause" | "resume", hold?: string) => {
    setBusy(true);
    setAsking(null);
    setError(null);
    try {
      await post(`/api/routines/${encodeURIComponent(name)}/${action}`, hold ? { hold } : {});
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
      {loopLine(loop) && <div className="sub">{loopLine(loop)}</div>}
      {paused ? <div className="sub">{holdLine(paused)}</div> : nextLine(next) && <div className="sub">{nextLine(next)}</div>}
      {why && <pre className="prompt" style={{ whiteSpace: "pre-wrap", fontFamily: "inherit" }}>{why}</pre>}
      {run && run.steps.length > 0 && (
        <details className="run-steps">
          <summary>Steps ({run.steps.length})</summary>
          <ul>{run.steps.map((s) => <li key={s.id} className={s.status === "failed" ? "error" : undefined}>{stepLine(s)}</li>)}</ul>
        </details>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions">
        {run && canStop(run) && <button disabled={busy} aria-pressed={asking === "stop"} onClick={() => (asking === "stop" ? void start("stop") : setAsking("stop"))} style={{ minHeight: 44 }}>{stopLabel(asking === "stop")}</button>}
      </div>
      {(!run || canRun(run) || canRetry(run)) && (
        <div className="actions">
          {run && canRetry(run) && <button disabled={busy} onClick={() => void start("retry")} style={{ minHeight: 44 }}>Retry</button>}
          {(!run || canRun(run)) && <button disabled={busy} aria-pressed={asking === "run"} onClick={() => (asking === "run" ? void start("run") : setAsking("run"))} style={{ minHeight: 44 }}>{runLabel(asking === "run")}</button>}
        </div>
      )}
      <div className="actions">
        {paused ? (
          <button disabled={busy} onClick={() => void start("resume")} style={{ minHeight: 44 }}>Resume</button>
        ) : (
          <>
            <button disabled={busy} onClick={() => void start("pause", "1d")} style={{ minHeight: 44 }}>Pause 1 day</button>
            <button disabled={busy} onClick={() => void start("pause", "7d")} style={{ minHeight: 44 }}>Pause 1 week</button>
          </>
        )}
      </div>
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
      {runs.map((r) => <RunCard key={r.routine} name={r.routine} sub={runLine(r)} run={r} paused={known.find((k) => k.name === r.routine)?.paused ?? null} next={known.find((k) => k.name === r.routine)?.next ?? null} loop={known.find((k) => k.name === r.routine)?.loop ?? null} onStarted={onStarted} />)}
      {idle.map((k) => <RunCard key={k.name} name={k.name} sub={`never run · ${scheduleLine(k)}`} run={null} paused={k.paused ?? null} next={k.next ?? null} loop={k.loop ?? null} onStarted={onStarted} />)}
    </>
  );
}
