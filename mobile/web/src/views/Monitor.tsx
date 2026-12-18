import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { usePoll, useScrollPlace } from "../hooks.ts";
import { minutesLabel, timeAgo } from "../logic.ts";
import { dayLabel, hoursLabel, planByPane, sendText, type MonitorData, type MonPane, type PaneWork, type PlanData } from "../monitorLogic.ts";
import { go, } from "../router.ts";
import { paneHash } from "../hash.ts";
import { backTabHash } from "../tabMemory.ts";
import { useAsk } from "../ui/AskBox.tsx";
import { AgentTotals } from "../ui/AgentTotals.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { QuotaStrip } from "../ui/QuotaStrip.tsx";
import { SystemStrip } from "../ui/SystemStrip.tsx";

const STATE = { attention: "waits for you", working: "working", idle: "idle" } as const;

function PaneRow({ p }: { p: MonPane }) {
  const bits = [`${STATE[p.status]} ${minutesLabel(Math.max(1, Math.round(p.forMs / 60_000)))}`, p.contextPercent === null ? "" : `context ${Math.round(p.contextPercent)}%`, p.ahead > 0 ? `↑${p.ahead} unpushed` : "", p.changed > 0 ? `${p.changed} changed` : ""].filter(Boolean);
  return (
    <button className={`mon-pane ${p.status}`} onClick={() => go(paneHash(p.paneId))}>
      <strong>{p.name}</strong>
      <small>{bits.join(" · ")}</small>
    </button>
  );
}

function WorkCard({ g, day }: { g: PaneWork; day: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | string>("idle");
  const { ask, node } = useAsk();
  const send = async () => {
    if (!g.paneId || !(await ask(`Type this day's plan into ${g.pane}?`, `send the plan to ${g.pane}`))) return;
    setState("sending");
    try {
      await post(`/api/panes/${encodeURIComponent(g.paneId)}/reply`, { text: sendText(g, dayLabel(day)) });
      setState("sent");
    } catch (err) {
      setState((err as Error).message);
    }
  };
  return (
    <div className="card mon-work">
      <div className="mon-work-head">
        <strong>{g.pane}</strong>
        <span className="chip">{hoursLabel(g.minutes)}</span>
      </div>
      <ol>
        {g.lines.map((l, i) => (
          <li key={`${l.taskId ?? l.task}-${i}`}>
            <span>{l.task}</span>
            <small>{[l.project, hoursLabel(l.minutes), l.why].filter(Boolean).join(" · ")}</small>
          </li>
        ))}
      </ol>
      {g.paneId === null && <small className="muted">No pane fits these: open one for the project.</small>}
      {g.paneId !== null && state !== "sent" && (
        <div className="actions">
          <button className="primary" data-track="Monitor send" disabled={state === "sending"} onClick={() => void send()}>{state === "sending" ? "Sending…" : `Send to ${g.pane}`}</button>
        </div>
      )}
      {state === "sent" && <small className="ok">Sent to {g.pane}.</small>}
      {state !== "idle" && state !== "sending" && state !== "sent" && <small className="bad" role="alert">{state}</small>}
      {node}
    </div>
  );
}

/** Which panes the plan is for. Ticking all of them saves null, so a pane opened later is planned too. */
function PaneScope({ panes, chosen, onChange }: { panes: MonPane[]; chosen: string[] | null; onChange: (ids: string[] | null) => void }) {
  if (panes.length < 2) return null;
  // A saved choice whose panes are all gone plans for every pane (as the server does), so the boxes show that.
  const live = chosen?.some((id) => panes.some((p) => p.paneId === id)) ? chosen : null;
  const on = (id: string) => live === null || live.includes(id);
  const flip = (id: string) => {
    const now = panes.filter((p) => on(p.paneId) !== (p.paneId === id)).map((p) => p.paneId);
    if (now.length) onChange(now.length === panes.length ? null : now);
  };
  return (
    <fieldset className="mon-scope">
      <legend>Plan for these panes</legend>
      {panes.map((p) => (
        <label key={p.paneId}><input type="checkbox" checked={on(p.paneId)} onChange={() => flip(p.paneId)} /> {p.name} <small className="muted">{p.folder}</small></label>
      ))}
    </fieldset>
  );
}

function PlanSection({ panes }: { panes: MonPane[] }) {
  const [fast, setFast] = useState(false);
  const plan = usePoll<PlanData>("/api/monitor/plan", fast ? 3000 : 30_000);
  const [error, setError] = useState<string | null>(null);
  const working = plan.data?.status.state === "working";
  useEffect(() => setFast(working), [working]);
  const [form, setForm] = useState<PlanData["settings"] | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (plan.data && !form) setForm(plan.data.settings);
  }, [plan.data, form]);

  const now = async () => {
    setError(null);
    try {
      await post("/api/monitor/plan");
      plan.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const choose = async (ids: string[] | null) => {
    setError(null);
    try {
      await post("/api/monitor/panes", { paneIds: ids });
      plan.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const save = async () => {
    if (!form) return;
    setError(null);
    try {
      await post("/api/monitor/settings", form);
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const p = plan.data?.plan ?? null;
  const total = p ? p.lines.reduce((n, l) => n + l.minutes, 0) : 0;
  const status = plan.data?.status;
  return (
    <section className="mon-section" aria-label="Plan">
      <h2>{p ? `Plan for ${dayLabel(p.for)}` : "Plan"}</h2>
      {p && <p className="muted">{p.lines.length} task{p.lines.length === 1 ? "" : "s"}, {hoursLabel(total)}, made {timeAgo(p.madeAt)}</p>}
      {p?.summary && <p>{p.summary}</p>}
      {!p && !working && <p className="muted">No plan yet. It is written each day at {plan.data?.settings.time ?? "17:30"}, or tap Plan now.</p>}
      {working && <p className="muted" role="status">Writing the plan…</p>}
      {status?.state === "failed" && <div className="error" role="alert">{status.error}</div>}
      {error && <div className="error" role="alert">{error}</div>}
      <PaneScope panes={panes} chosen={plan.data?.settings.paneIds ?? null} onChange={(ids) => void choose(ids)} />
      <div className="actions">
        <button className="primary" data-track="Monitor plan now" disabled={working} onClick={() => void now()}>{p ? "Plan again" : "Plan now"}</button>
      </div>
      {p && planByPane(p.lines).map((g) => <WorkCard key={g.paneId ?? "none"} g={g} day={p.for} />)}
      {form && (
        <details className="mon-settings">
          <summary>Daily plan settings</summary>
          <label><input type="checkbox" checked={form.enabled} onChange={(e) => { setSaved(false); setForm({ ...form, enabled: e.target.checked }); }} /> Write it every day</label>
          <label>At <input type="time" value={form.time} onChange={(e) => { setSaved(false); setForm({ ...form, time: e.target.value }); }} /></label>
          <label><input type="checkbox" checked={form.notify} onChange={(e) => { setSaved(false); setForm({ ...form, notify: e.target.checked }); }} /> Notify me when it is ready</label>
          <div className="actions"><button onClick={() => void save()}>Save</button>{saved && <small className="ok">Saved.</small>}</div>
        </details>
      )}
    </section>
  );
}

/** The one place for the whole day: every pane's workload by project, the boards, resources, tokens and quota, the issues to settle today, and tomorrow's plan. */
export function Monitor() {
  const place = useScrollPlace("monitor");
  const mon = usePoll<MonitorData>("/api/monitor", 10_000);
  const d = mon.data;
  const working = d?.panes.filter((p) => p.status === "working").length ?? 0;
  const waiting = d?.panes.filter((p) => p.status === "attention").length ?? 0;
  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Monitor</h1>
      </header>
      <main className="content" ref={place}>
        <OfflineNote />
        {mon.error && <div className="error" role="alert">{mon.error}</div>}
        {d && (
          <section className="mon-section" aria-label="Today">
            <p className="mon-head">
              <strong>{d.panes.length}</strong> panes · <strong>{working}</strong> working · <strong className={waiting ? "bad" : ""}>{waiting}</strong> waiting · <strong>{d.issues.length}</strong> to settle · <strong>{d.openTasks}</strong> open tasks
            </p>
            {d.failedBoards.length > 0 && <p className="muted">Could not read the boards of {d.failedBoards.join(", ")}.</p>}
          </section>
        )}
        {d && (
          <section className="mon-section" aria-label="To settle today">
            <h2>To settle today</h2>
            {d.issues.length === 0 && <p className="muted">Nothing needs you.</p>}
            {d.issues.map((i, n) => {
              const text = <><span className={`dot ${i.level}`} aria-hidden="true" /> {i.text}</>;
              return i.paneId ? (
                <button key={n} className="mon-issue" onClick={() => go(paneHash(i.paneId!))}>{text}</button>
              ) : (
                <div key={n} className="mon-issue">{text}</div>
              );
            })}
          </section>
        )}
        <PlanSection panes={d?.panes ?? []} />
        {d && (
          <section className="mon-section" aria-label="Projects">
            <h2>Projects</h2>
            {d.projects.map((pr) => {
              const t = pr.tasks;
              const open = t ? t.todo + t.inProgress + t.blocked + t.failed : 0;
              return (
                <div key={pr.project} className="card mon-project">
                  <div className="mon-work-head">
                    <strong>{pr.project}</strong>
                    <small>{pr.panes === 0 ? "no pane" : `${pr.working} working, ${pr.waiting} waiting, ${pr.idle} idle`}</small>
                  </div>
                  {t && <small className="muted">{open === 0 ? "no open tasks" : `${t.inProgress} in progress, ${t.todo} to do${t.blocked ? `, ${t.blocked} blocked` : ""}${t.failed ? `, ${t.failed} failed` : ""}`} · {t.done} done</small>}
                  {d.panes.filter((p) => p.folder === pr.project).map((p) => <PaneRow key={p.paneId} p={p} />)}
                </div>
              );
            })}
          </section>
        )}
        <section className="mon-section" aria-label="Resources, tokens and quota">
          <h2>Resources, tokens and quota</h2>
          <SystemStrip screen="stats" />
          <AgentTotals range="today" onSelect={() => go("#/stats")} />
          <QuotaStrip />
        </section>
      </main>
    </div>
  );
}
