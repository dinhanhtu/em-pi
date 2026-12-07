import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { go } from "../router.ts";
import type { BadRoutineFile, GateItem, KnownRoutine, Pane, RoutineRun } from "../types.ts";
import { inProject, projectChips, projectName, projectOf } from "../routineLogic.ts";
import { answeredText, isAckGate, isApproveGate, isTextGate, selectionValid, submitLabel, expiresLabel } from "../gateLogic.ts";
import { gitLabel } from "../logic.ts";
import { RichText } from "../ui/RichText.tsx";
import { GateText } from "../ui/GateText.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { useProjectChoices } from "../ui/ProjectFolders.tsx";
import { RoutineRuns } from "../ui/RoutineRuns.tsx";
import { BackIcon } from "../ui/icons.tsx";

/** What the project is at while a "commit and push?" waits: the branch and how much is uncommitted. */
function GateGit({ routine }: { routine: string }) {
  const git = usePoll<{ git: Pane["git"] }>(`/api/routines/${encodeURIComponent(routine)}/git`, 5000).data?.git ?? null;
  const label = gitLabel(git);
  return label ? <div className="sub">Project now: {label}</div> : null;
}

function GateCard({ gate, project, onAnswered }: { gate: GateItem; project: string | null; onAnswered: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const expiry = expiresLabel(gate);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (gate.multi) {
        if (next.has(id)) next.delete(id);
        else next.add(id);
      } else {
        next.clear();
        if (!prev.has(id)) next.add(id);
      }
      return next;
    });
  };

  const submit = async (ids: string[]) => {
    setBusy(true);
    setError(null);
    try {
      await post(`/api/gates/${encodeURIComponent(gate.id)}/answer`, { selected: ids });
      onAnswered();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const isApprove = isApproveGate(gate);
  const isAck = isAckGate(gate);
  const valid = selectionValid(gate, selected);

  return (
    <div className="card">
      <div className="project">{gate.title}</div>
      <div className="sub">{[gate.routine, project && projectName(project), expiry].filter(Boolean).join(" · ")}</div>
      {isApprove && project && <GateGit routine={gate.routine} />}
      {gate.body && <RichText text={gate.body} />}
      {error && <div className="error" role="alert" style={{ marginTop: 8 }}>{error}</div>}

      {isTextGate(gate) ? (
        <GateText gate={gate} onAnswered={onAnswered} />
      ) : (isApprove || isAck) ? (
        <div className="actions">
          {gate.options.map((o) => (
            <button key={o.id} disabled={busy} onClick={() => void submit([o.id])} style={{ minHeight: 44 }}>
              {o.label}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div style={{ marginTop: 10 }}>
            {gate.options.map((o) => (
              <label key={o.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, minHeight: 44, padding: "4px 0" }}>
                <input
                  type={gate.multi ? "checkbox" : "radio"}
                  name={`gate-${gate.id}`}
                  checked={selected.has(o.id)}
                  onChange={() => toggle(o.id)}
                  style={{ marginTop: 4, flexShrink: 0 }}
                />
                <span>
                  <strong>{o.label}</strong>
                  {o.detail && <span className="sub" style={{ display: "block" }}>{o.detail}</span>}
                </span>
              </label>
            ))}
          </div>
          <div className="actions">
            <button disabled={busy || !valid} onClick={() => void submit([...selected])} style={{ minHeight: 44 }}>
              {submitLabel(selected)}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function AnsweredCard({ gate }: { gate: GateItem }) {
  const chosen = answeredText(gate);
  return (
    <div className="card" style={{ opacity: 0.6 }}>
      <div className="project">{gate.title}</div>
      <div className="sub">{gate.routine} · {gate.status} · {chosen}</div>
    </div>
  );
}

export function Inbox() {
  const list = usePoll<{ gates: GateItem[] }>("/api/gates", 5_000);
  const routines = usePoll<{ runs: RoutineRun[]; known?: KnownRoutine[]; bad?: BadRoutineFile[]; listed?: boolean }>("/api/routines", 10_000);
  const runs = routines.data?.runs ?? [];
  const known = routines.data?.known ?? [];
  const bad = routines.data?.bad ?? [];
  const [pick, setPick] = useState<string | null>(null);
  const { choices, reload: reloadChoices } = useProjectChoices();
  const chips = projectChips(known);
  const mine = (g: GateItem) => inProject(pick, known.find((k) => k.name === g.routine));
  const open = (list.data?.gates ?? []).filter((g) => g.status === "open" && mine(g));
  const done = (list.data?.gates ?? []).filter((g) => g.status !== "open" && mine(g));

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>Inbox</h1>
      </header>
      <main className="content">
        <OfflineNote />
        {list.error && <div className="error" role="alert">{list.error}</div>}
        {list.data && open.length === 0 && done.length === 0 && runs.length === 0 && known.length === 0 && bad.length === 0 && (
          <div className="notice">Nothing waiting for you.</div>
        )}
        {chips.length > 0 && (
          <div className="actions" role="group" aria-label="Project">
            {[{ folder: null as string | null, name: "All" }, ...chips].map((c) => (
              <button key={c.folder ?? "all"} aria-pressed={pick === c.folder} className={pick === c.folder ? "primary" : undefined} onClick={() => setPick(c.folder)} style={{ minHeight: 44 }}>{c.name}</button>
            ))}
          </div>
        )}
        {open.map((g) => (
          <GateCard key={g.id} gate={g} project={projectOf(known.find((k) => k.name === g.routine))} onAnswered={list.reload} />
        ))}
        <RoutineRuns runs={runs} known={known} bad={bad} listed={routines.data?.listed ?? false} pick={pick} choices={choices} onChoices={reloadChoices} onStarted={routines.reload} />
        {done.length > 0 && (
          <>
            <div className="section-label">Answered</div>
            {done.map((g) => <AnsweredCard key={g.id} gate={g} />)}
          </>
        )}
      </main>
    </div>
  );
}
