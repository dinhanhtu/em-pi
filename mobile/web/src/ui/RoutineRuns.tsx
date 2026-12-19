import { useEffect, useState } from "react";
import { del, post } from "../api.ts";
import { useStoredChoice, useStoredFlag } from "../hooks.ts";
import { resultNote, canRetry, canRun, canStop, badFileRequest, failureText, fileName, fixRequest, holdLine, inProject, liveNote, skippedNote, loopLine, neverRun, nextLine, planRows, projectName, projectOf, runCardTone, runLabel, runLine, scheduleLine, sortRuns, stepsCount, stopLabel, stopNoteText } from "../routineLogic.ts";
import { StreakNote } from "./StreakNote.tsx";
import type { BadRoutineFile, KnownRoutine, RoutineRun } from "../types.ts";
import { NewRoutine, RoutineEditor } from "./RoutineEditor.tsx";
import { type Choices, ProjectFolders } from "./ProjectFolders.tsx";
import { ResultText } from "./ResultText.tsx";
import { OutputText } from "./RichText.tsx";
import { AgentSwitch } from "./AgentSwitch.tsx";
import { RoutineOptions } from "./RoutineOptions.tsx";
import { RunHistory } from "./RunHistory.tsx";
import { PlanFlow } from "./PlanFlow.tsx";
import { PlanTimeline } from "./PlanTimeline.tsx";
import { StepList } from "./StepList.tsx";
import { StepOutputs } from "./StepOutputs.tsx";
import { RoutineCost } from "./RoutineCost.tsx";
import { StepSessions } from "./StepSessions.tsx";

function RunCard({ name, sub, run, k, listed, onStarted }: { name: string; sub: string; run: RoutineRun | null; k: KnownRoutine | null; listed: boolean; onStarted: () => void }) {
  // `em` answered and has no routine by this name: only its old runs are left.
  const gone = listed && run !== null && !k;
  const note = run ? resultNote(run) : null;
  const paused = k?.paused ?? null;
  const plan = planRows(k?.plan);
  // Per routine: one routine's run is watched as a timeline while another's plan is read as a list.
  const [view, setView] = useStoredChoice(`em-pi.inbox.${name}.plan-view`, ["list", "flow", "time"] as const, "list");
  const [planOpen, setPlanOpen] = useStoredFlag(`em-pi.inbox.${name}.plan`, false);
  const [stepsOpen, setStepsOpen] = useStoredFlag(`em-pi.inbox.${name}.steps`, false);
  const [moreOpen, setMoreOpen] = useState(false);
  // The Time view needs a run to draw.
  const shown = view === "time" && !run ? "list" : view;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<"run" | "stop" | "clear" | null>(null);
  const [editing, setEditing] = useState(false);
  const canEdit = Boolean(k?.file) && !editing;
  const hasMore = canEdit || !paused;
  const [hint, setHint] = useState<string | undefined>(undefined);
  // em's answer to a stop, kept until the run's status actually changes: a stop that only asked the tick can take a while to land.
  const [stopNote, setStopNote] = useState<{ text: string; status: string } | null>(null);
  const why = run ? failureText(run) : null;
  const sched = k ? { days: k.days, windows: k.windows } : undefined;
  const live = run ? liveNote(run, Date.now(), sched) : null;
  const skipped = run ? skippedNote(run) : null;
  const folder = projectOf(k);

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
    setStopNote(null);
    try {
      const res = await post<{ ok: boolean; note?: string }>(`/api/routines/${encodeURIComponent(name)}/${action}`, hold ? { hold } : {});
      if (action === "stop" && res.note) setStopNote({ text: stopNoteText(res.note), status: run?.status ?? "" });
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

  const clear = async () => {
    setBusy(true);
    setAsking(null);
    setError(null);
    setStopNote(null);
    try {
      await del(`/api/routines/${encodeURIComponent(name)}/runs`);
      onStarted();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };

  const tone = run ? runCardTone(run) : "";
  return (
    <div className={`card${tone ? ` ${tone}` : ""}`}>
      <div className="project">{name}</div>
      <div className="sub">{sub}</div>
      {note && <div className={`sub result-${note.tone}`}>{note.label}<ResultText routine={name} text={note.text} /></div>}
      {live && <div className={`live-note ${live.tone}${live.slow ? " slow" : ""}`} role="status">{live.text}</div>}
      {stopNote && run && run.status === stopNote.status && <div className="live-note idle" role="status">{stopNote.text}</div>}
      {skipped && <div className="live-note idle" role="status">{skipped}</div>}
      {run && <StreakNote run={run} held={!!paused} busy={busy} onPause={() => void start("pause", "7d")} />}
      {k?.description && <div className="sub">{k.description}</div>}
      {folder && <div className="sub">Project: <b>{projectName(folder)}</b> · {folder}</div>}
      {run && k && <div className="sub">{scheduleLine(k)}</div>}
      <RoutineCost name={name} />
      {loopLine(k?.loop) && <div className="sub">{loopLine(k?.loop)}</div>}
      {paused ? <div className="sub">{holdLine(paused)}</div> : nextLine(k?.next) && <div className="sub">{nextLine(k?.next)}</div>}
      {!paused && k?.waiting && <div className="sub">{k.waiting}</div>}
      {k?.options && k.options.length > 0 && !gone && <RoutineOptions name={name} options={k.options} onChanged={onStarted} />}
      {plan.length > 0 && (
        <details className="run-steps" open={planOpen} onToggle={(e) => setPlanOpen(e.currentTarget.open)}>
          <summary data-track="Plan">Plan ({plan.length} {plan.length === 1 ? "step" : "steps"})</summary>
          <div className="actions" role="group" aria-label="Plan view">
            <button aria-pressed={shown === "list"} onClick={() => setView("list")} style={{ minHeight: 44 }}>List</button>
            <button aria-pressed={shown === "flow"} onClick={() => setView("flow")} style={{ minHeight: 44 }}>Flow</button>
            {run && <button aria-pressed={shown === "time"} onClick={() => setView("time")} style={{ minHeight: 44 }}>Time</button>}
          </div>
          {shown === "time" && run ? <PlanTimeline plan={k?.plan} run={run} running={run.current && live?.tone === "live" ? run.current.step : undefined} />
            : shown === "flow" ? <PlanFlow plan={k?.plan} run={run} running={run?.current && live?.tone === "live" ? run.current.step : undefined} /> : <ul>{plan.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        </details>
      )}
      {why && <OutputText text={why} />}
      {run && canRetry(run) && !gone && <AgentSwitch name={name} why={why} options={k?.options} onDone={onStarted} />}
      {run && (run.steps.length > 0 || (run.current && live?.tone === "live")) && (
        <details className="run-steps" open={stepsOpen} onToggle={(e) => setStepsOpen(e.currentTarget.open)}>
          <summary data-track="Steps">Steps ({stepsCount(run.steps)}{live?.tone === "live" ? ", one running" : ""})</summary>
          <StepList steps={run.steps} running={run.current && live?.tone === "live" ? run.current.step : undefined} />
          <StepOutputs routine={run.routine} runKey={run.key} />
          <StepSessions routine={run.routine} runKey={run.key} />
        </details>
      )}
      {listed && k && !k.file && <div className="sub">Editing needs a newer `em` on the computer (run `just build` in the em folder).</div>}
      {gone && <div className="sub">em lists no routine by this name, so no check advances it: its file was removed, or it lives in a project folder that is not under Project folders (add the folder back there).</div>}
      {run && <RunHistory routine={name} plan={k?.plan} sched={sched} />}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions">
        {run && canStop(run) && <button disabled={busy} aria-pressed={asking === "stop"} onClick={() => (asking === "stop" ? void start("stop") : setAsking("stop"))} style={{ minHeight: 44 }}>{stopLabel(asking === "stop")}</button>}
      </div>
      {gone && !canStop(run) && (
        <div className="actions">
          <button disabled={busy} aria-pressed={asking === "clear"} onClick={() => (asking === "clear" ? void clear() : setAsking("clear"))} style={{ minHeight: 44 }}>{asking === "clear" ? "Clear it?" : "Clear history"}</button>
        </div>
      )}
      {!gone && (!run || canRun(run) || canRetry(run)) && (
        <div className="actions">
          {run && canRetry(run) && <button disabled={busy} onClick={() => void start("retry")} style={{ minHeight: 44 }}>Retry</button>}
          {(!run || canRun(run)) && <button disabled={busy} aria-pressed={asking === "run"} onClick={() => (asking === "run" ? void start("run") : setAsking("run"))} style={{ minHeight: 44 }}>{runLabel(asking === "run")}</button>}
        </div>
      )}
      {editing && k?.file && <RoutineEditor file={k.file} hint={hint} onClose={() => (setEditing(false), setHint(undefined))} onSaved={onStarted} onRetry={run && canRetry(run) ? () => void start("retry") : undefined} />}
      {!gone && (
        <div className="actions">
          {paused && <button disabled={busy} onClick={() => void start("resume")} style={{ minHeight: 44 }}>Resume</button>}
          {/* Run, Retry, Stop and Resume stay out; the rarer ones share one chip, and using one shuts it. */}
          {hasMore && !moreOpen && <button disabled={busy} aria-expanded={false} data-track="Routine more" onClick={() => setMoreOpen(true)} style={{ minHeight: 44 }}>More {"\u25be"}</button>}
          {hasMore && moreOpen && (
            <>
              {canEdit && <button disabled={busy} onClick={() => (setMoreOpen(false), setEditing(true))} style={{ minHeight: 44 }}>Edit</button>}
              {canEdit && run && fixRequest(run) && <button disabled={busy} onClick={() => (setMoreOpen(false), setHint(fixRequest(run) ?? undefined), setEditing(true))} style={{ minHeight: 44 }}>Fix with words</button>}
              {!paused && (
                <>
                  <button disabled={busy} onClick={() => (setMoreOpen(false), void start("pause", "1d"))} style={{ minHeight: 44 }}>Pause 1 day</button>
                  <button disabled={busy} onClick={() => (setMoreOpen(false), void start("pause", "7d"))} style={{ minHeight: 44 }}>Pause 1 week</button>
                </>
              )}
              <button aria-label="Hide" onClick={() => setMoreOpen(false)} style={{ minHeight: 44 }}>{"\u00d7"}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** A routine file `em` could not load: its error, and a way to open it and fix it. */
function BadFile({ b, onSaved }: { b: BadRoutineFile; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [hint, setHint] = useState<string | undefined>(undefined);
  return (
    <>
      <div className="error" role="alert">{fileName(b.file)}: {b.error}</div>
      {editing
        ? <RoutineEditor file={b.file} hint={hint} onClose={() => (setEditing(false), setHint(undefined))} onSaved={onSaved} />
        : (
          <div className="actions">
            <button onClick={() => setEditing(true)} style={{ minHeight: 44 }}>Edit {fileName(b.file)}</button>
            <button onClick={() => (setHint(badFileRequest(b.error)), setEditing(true))} style={{ minHeight: 44 }}>Fix with words</button>
          </div>
        )}
    </>
  );
}

export function RoutineRuns({ runs, known, bad, listed, pick, choices, onChoices, onStarted }: { runs: RoutineRun[]; known: KnownRoutine[]; bad: BadRoutineFile[]; listed: boolean; pick: string | null; choices: Choices; onChoices: () => void; onStarted: () => void }) {
  const byName = (name: string) => known.find((k) => k.name === name) ?? null;
  const shown = sortRuns(runs.filter((r) => inProject(pick, byName(r.routine))));
  const idle = neverRun(known, runs).filter((k) => inProject(pick, k));
  const [created, setCreated] = useState<string | null>(null);
  return (
    <>
      <div className="section-label">Routines</div>
      {bad.map((b) => <BadFile key={b.file} b={b} onSaved={onStarted} />)}
      {shown.map((r) => <RunCard key={r.routine} name={r.routine} sub={runLine(r)} run={r} k={byName(r.routine)} listed={listed} onStarted={onStarted} />)}
      {idle.map((k) => <RunCard key={k.name} name={k.name} sub={`never run · ${scheduleLine(k)}`} run={null} k={k} listed={listed} onStarted={onStarted} />)}
      {created && <RoutineEditor file={created} onClose={() => setCreated(null)} onSaved={onStarted} />}
      <ProjectFolders choices={choices} onChanged={() => (onChoices(), onStarted())} />
      <NewRoutine choices={choices} onCreated={(file) => { setCreated(file); onChoices(); onStarted(); }} />
    </>
  );
}
