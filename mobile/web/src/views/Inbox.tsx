import { useState } from "react";
import { useBarInsets } from "../useBarInsets.ts";
import { post } from "../api.ts";
import { usePoll, useScrollPlace, useStoredText } from "../hooks.ts";
import { go } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import type { BadRoutineFile, GateItem, KnownRoutine, Pane, RoutineRun } from "../types.ts";
import { INBOX_ALL, inProject, projectAttention, projectChips, projectName, projectOf, validProjectPick } from "../routineLogic.ts";
import { ackGates, answeredText, answerLabel, answerError, isAckGate, isApproveGate, isTextGate, selectionValid, submitLabel, expiresLabel, askedLabel } from "../gateLogic.ts";
import { AutopilotCard } from "../ui/AutopilotCard.tsx";
import { AckAll } from "../ui/AckAll.tsx";
import { OutputText } from "../ui/RichText.tsx";
import { GateGit } from "../ui/GateGit.tsx";
import { GateSend } from "../ui/GateSend.tsx";
import { GatePanes } from "../ui/GatePanes.tsx";
import { GateText } from "../ui/GateText.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { OsNotices } from "../ui/OsNotices.tsx";
import { useProjectChoices } from "../ui/ProjectFolders.tsx";
import { RoutineRuns } from "../ui/RoutineRuns.tsx";
import { BackIcon } from "../ui/icons.tsx";

function GateCard({ gate, project, panes, onAnswered }: { gate: GateItem; project: string | null; panes: readonly Pane[]; onAnswered: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const expiry = expiresLabel(gate);
  const asked = askedLabel(gate);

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
      const refusal = answerError((err as Error).message);
      setError(refusal.text);
      setGone(refusal.gone);
      setBusy(false);
      setSent(null);
    }
  };

  const isApprove = isApproveGate(gate);
  const isAck = isAckGate(gate);
  const valid = selectionValid(gate, selected);

  return (
    <div className="card">
      <div className="project">{gate.title}</div>
      <div className="sub">{[gate.routine, project && projectName(project), asked, expiry].filter(Boolean).join(" · ")}</div>
      {isApprove && project && <GateGit routine={gate.routine} />}
      {gate.body && <OutputText text={gate.body} />}
      <GateSend gate={gate} />
      <GatePanes panes={panes} folder={project} />
      {error && !gone && <div className="error" role="alert" style={{ marginTop: 8 }}>{error}</div>}

      {gone ? (
        <div className="error" role="alert" style={{ marginTop: 8 }}>{error}</div>
      ) : isTextGate(gate) ? (
        <GateText gate={gate} onAnswered={onAnswered} />
      ) : (isApprove || isAck) ? (
        <div className="actions">
          {gate.options.map((o) => (
            <button key={o.id} data-track="Answer" disabled={busy} onClick={() => { setSent(o.id); void submit([o.id]); }} style={{ minHeight: 44 }}>
              {answerLabel(o.label, o.id, sent)}
            </button>
          ))}
        </div>
      ) : (
        <>
          <div style={{ marginTop: 10 }}>
            {gate.options.map((o) => (
              <label key={o.id} data-track="Question option" style={{ display: "flex", alignItems: "flex-start", gap: 10, minHeight: 44, padding: "4px 0" }}>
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
  const app = useBarInsets();
  const place = useScrollPlace("inbox");
  const list = usePoll<{ gates: GateItem[] }>("/api/gates", 5_000);
  const routines = usePoll<{ runs: RoutineRun[]; known?: KnownRoutine[]; bad?: BadRoutineFile[]; listed?: boolean }>("/api/routines", 10_000);
  const runs = routines.data?.runs ?? [];
  const known = routines.data?.known ?? [];
  const bad = routines.data?.bad ?? [];
  const [rawPick, setRawPick] = useStoredText("em-pi.inbox.project", INBOX_ALL);
  const { choices, reload: reloadChoices } = useProjectChoices();
  const chips = projectChips(known);
  const pick = validProjectPick(rawPick, chips);
  const mine = (g: GateItem) => inProject(pick, known.find((k) => k.name === g.routine));
  const openAll = (list.data?.gates ?? []).filter((g) => g.status === "open");
  const panes = usePoll<Pane[]>(openAll.length ? "/api/panes" : null, 5_000);
  const open = openAll.filter(mine);
  const done = (list.data?.gates ?? []).filter((g) => g.status !== "open" && mine(g));
  const [projectsOpen, setProjectsOpen] = useState(false);
  const pickName = pick === null ? "All" : (chips.find((c) => c.folder === pick)?.name ?? "All");
  const pickCount = projectAttention(pick, openAll, runs, known);
  const allCount = projectAttention(null, openAll, runs, known);
  // What waits in the other projects must not hide behind the shut chip.
  const pickLabel = `${pickName}${pickCount > 0 ? ` \u00b7 ${pickCount}` : ""}${allCount > pickCount ? ` (${allCount} in all)` : ""}`;

  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Inbox</h1>
      </header>
      <main className="content" data-page="inbox" ref={place}>
        <OfflineNote />
        <AutopilotCard />
        {list.error && <div className="error" role="alert">{list.error}</div>}
        {list.data && open.length === 0 && done.length === 0 && runs.length === 0 && known.length === 0 && bad.length === 0 && (
          <div className="notice">Nothing waiting for you.</div>
        )}
        {chips.length > 0 && (
          <div className="actions" role="group" aria-label="Project">
            {/* Shut it is one chip naming the project with what waits there; a tap lists them, and picking one shuts it. */}
            {projectsOpen ? (
              <>
                {[{ folder: null as string | null, name: "All" }, ...chips].map((c) => {
                  const count = projectAttention(c.folder, openAll, runs, known);
                  return (
                    <button key={c.folder ?? "all"} data-track="Inbox project chip" aria-pressed={pick === c.folder} className={pick === c.folder ? "primary" : undefined} onClick={() => { setRawPick(c.folder ?? INBOX_ALL); setProjectsOpen(false); }} style={{ minHeight: 44 }}>{c.name}{count > 0 ? ` \u00b7 ${count}` : ""}</button>
                  );
                })}
                <button aria-label="Hide the projects" onClick={() => setProjectsOpen(false)} style={{ minHeight: 44 }}>{"\u00d7"}</button>
              </>
            ) : (
              <button data-track="Inbox project picker" aria-expanded={false} aria-label={`Project: ${pickLabel}`} onClick={() => setProjectsOpen(true)} style={{ minHeight: 44 }}>{pickLabel} {"\u25be"}</button>
            )}
          </div>
        )}
        <AckAll gates={ackGates(open)} onDone={list.reload} />
        {open.map((g) => (
          <GateCard key={g.id} gate={g} project={projectOf(known.find((k) => k.name === g.routine))} panes={panes.data ?? []} onAnswered={list.reload} />
        ))}
        <OsNotices />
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
