import { useEffect, useState } from "react";
import { useBarInsets } from "../useBarInsets.ts";
import { post } from "../api.ts";
import { usePoll, useScrollPlace } from "../hooks.ts";
import { minutesLabel, timeAgo } from "../logic.ts";
import { accountSummary } from "../logic.ts";
import { dayLabel, hoursLabel, planByPane, sendText, stageNo, stageRuns, type MonitorData, type MonPane, type PaneWork, type PlanData } from "../monitorLogic.ts";
import type { Pane, PaneAccount } from "../types.ts";
import { ModelField } from "../ui/ModelField.tsx";
import { pinLeft } from "../ui/PaneAccount.tsx";
import { go, } from "../router.ts";
import { paneHash } from "../hash.ts";
import { backTabHash } from "../tabMemory.ts";
import { useAsk } from "../ui/AskBox.tsx";
import { ActivityStrip } from "../ui/ActivityStrip.tsx";
import { AgentTotals } from "../ui/AgentTotals.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { QuotaStrip } from "../ui/QuotaStrip.tsx";
import { SystemStrip } from "../ui/SystemStrip.tsx";

const STATE = { attention: "waits for you", working: "working", idle: "idle" } as const;

function PaneRow({ p, live }: { p: MonPane; live?: Pane }) {
  const bits = [`${STATE[p.status]} ${minutesLabel(Math.max(1, Math.round(p.forMs / 60_000)))}`, p.contextPercent === null ? "" : `context ${Math.round(p.contextPercent)}%`, p.ahead > 0 ? `↑${p.ahead} unpushed` : "", p.changed > 0 ? `${p.changed} changed` : ""].filter(Boolean);
  return (
    <>
      <button className={`mon-pane ${p.status}`} onClick={() => go(paneHash(p.paneId))}>
        <strong>{p.name}</strong>
        {p.title && <span className="mon-title">{p.title}</span>}
        <small>{bits.join(" · ")}</small>
      </button>
      {/* Beside the button, not inside it: the strip has its own text and bars, and a button may hold only phrasing content. */}
      {live && <ActivityStrip pane={live} />}
    </>
  );
}

type EditLine = (index: number, edit: { stage?: number; paneId?: string | null; skip?: boolean }) => Promise<void>;

/** Skip, stage and pane of one task: shut it is one chip, and changing any of them shuts it again. */
function LineEdit({ l, panes, stages, edit }: { l: PaneWork["lines"][number]; panes: MonPane[]; stages: number; edit: EditLine }) {
  const [open, setOpen] = useState(false);
  const change = (c: Parameters<EditLine>[1]) => {
    setOpen(false);
    void edit(l.index, c);
  };
  if (!open) return <button className="mon-line-chip" aria-expanded={false} aria-pressed={!!l.skip} aria-label={`Change ${l.task}`} onClick={() => setOpen(true)}>{l.skip ? "Skipped" : "Skip"} {"\u00b7"} Stage {stageNo(l)} {"\u00b7"} Pane {"\u25be"}</button>;
  return (
    <div className="mon-line-edit">
      <label className="mon-skip">
        <input type="checkbox" aria-label={`Skip ${l.task}`} checked={!!l.skip} onChange={(e) => change({ skip: e.target.checked })} />
        Skip
      </label>
      <label>Stage
        <select aria-label={`Stage of ${l.task}`} value={stageNo(l)} onChange={(e) => change({ stage: Number(e.target.value) })}>
          {Array.from({ length: stages }, (_, k) => k + 1).map((st) => <option key={st} value={st}>{st}{st === 1 ? " (first)" : ""}</option>)}
        </select>
      </label>
      <label>Pane
        <select aria-label={`Pane of ${l.task}`} value={l.paneId ?? ""} onChange={(e) => change({ paneId: e.target.value || null })}>
          <option value="">none yet</option>
          {panes.map((p) => <option key={p.paneId} value={p.paneId} disabled={p.status === "attention"}>{p.name}{p.status === "attention" ? " (waiting)" : ""}</option>)}
        </select>
      </label>
      <button aria-label="Hide the task options" onClick={() => setOpen(false)}>{"\u00d7"}</button>
    </div>
  );
}

function WorkCard({ g, day, panes, stages, edit }: { g: PaneWork; day: string; panes: MonPane[]; stages: number; edit: EditLine }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | string>("idle");
  const [model, setModel] = useState("");
  const [pinTo, setPinTo] = useState("");
  const [open, setOpen] = useState(true);
  const [optsOpen, setOptsOpen] = useState(false);
  const { ask, node } = useAsk();
  // Which account the pane is on is the reason to pick a model: a provider prefix (anthropic/…, alibaba-token-plan/…) moves the pane to that plan.
  const account = usePoll<PaneAccount>(g.paneId ? `/api/panes/${encodeURIComponent(g.paneId)}/account` : null, 60_000);
  const who = account.data && !("error" in account.data) ? accountSummary(account.data) : null;
  const send = async () => {
    const via = model.trim();
    const pinLabel = account.data?.pinChoices?.find((c) => c.value === pinTo)?.label;
    if (!g.paneId || !(await ask(`Type this day's plan into ${g.pane}${via ? `, on ${via}` : ""}${pinLabel ? `, on account ${pinLabel}` : ""}?`, `send the plan to ${g.pane}`))) return;
    setState("sending");
    try {
      // The model first: a pane that is busy refuses it, and then nothing is typed.
      if (via) await post(`/api/panes/${encodeURIComponent(g.paneId)}/model`, { model: via });
      // The pin is for the provider of the model in use, so it comes after the model.
      if (pinTo) await post(`/api/panes/${encodeURIComponent(g.paneId)}/pin-account`, { account: pinTo });
      await post(`/api/panes/${encodeURIComponent(g.paneId)}/reply`, { text: sendText(g, dayLabel(day)) });
      setState("sent");
    } catch (err) {
      setState((err as Error).message);
    }
  };
  return (
    <div className="card mon-work">
      <button type="button" className="mon-work-head" aria-expanded={open} aria-label={`${g.pane}, ${g.lines.length} task${g.lines.length === 1 ? "" : "s"}`} data-track="Monitor card toggle" onClick={() => setOpen(!open)}>
        <strong><span aria-hidden="true">{open ? "▾" : "▸"}</span> {g.pane}</strong>
        <span className="chip">{open ? "" : `${g.lines.length} · `}{hoursLabel(g.minutes)}</span>
      </button>
      {/* hidden, not unmounted: a model or account chosen for Send survives a collapse. */}
      <div hidden={!open}>
      {who && <small className="muted">{[who.who, ...who.parts.map((p) => p.text)].filter(Boolean).join(" · ")}</small>}
      <ol>
        {g.lines.map((l) => (
          <li key={l.index} className={l.skip ? "mon-skipped" : undefined}>
            <span>{l.task}</span>
            <small><strong className={l.paneId ? "mon-to" : "mon-to bad"}>{l.paneId ? `→ ${l.pane}` : "→ no pane yet"}</strong> · {[l.project, hoursLabel(l.minutes), l.why].filter(Boolean).join(" · ")}</small>
            <LineEdit l={l} panes={panes} stages={stages} edit={edit} />
          </li>
        ))}
      </ol>
      {optsOpen && g.paneId !== null && state !== "sent" && <ModelField label="Implement with (optional)" placeholder={`keep ${who?.who ?? "its model"}`} value={model} onChange={setModel} disabled={state === "sending"} hint="Typed as /model <name> before the plan. The provider in the name picks the account plan; the pane must be idle." />}
      {optsOpen && g.paneId !== null && state !== "sent" && account.data?.pinChoices && (
        <label>Claude account (optional)
          <select aria-label="Claude account" value={pinTo} disabled={state === "sending"} onChange={(e) => setPinTo(e.target.value)}>
            <option value="">keep {who?.who ?? "its account"}</option>
            {account.data.pinChoices.map((c) => <option key={c.value} value={c.value}>{c.label}{pinLeft(c.windows)}</option>)}
          </select>
        </label>
      )}
      {g.paneId === null && <small className="muted">No pane fits these: open one for the project.</small>}
      {g.paneId !== null && state !== "sent" && (
        <div className="actions">
          <button className="primary" data-track="Monitor send" disabled={state === "sending" || g.lines.every((l) => l.skip)} onClick={() => void send()}>{state === "sending" ? "Sending…" : `Send to ${g.pane}`}</button>
          <button aria-expanded={optsOpen} aria-pressed={!!model.trim() || !!pinTo} onClick={() => setOptsOpen(!optsOpen)}>{account.data?.pinChoices ? "Model \u00b7 Account" : "Model"} {optsOpen ? "\u25b4" : "\u25be"}</button>
        </div>
      )}
      {state === "sent" && <small className="ok">Sent to {g.pane}.</small>}
      {state !== "idle" && state !== "sending" && state !== "sent" && <small className="bad" role="alert">{state}</small>}
      </div>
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

/** The talk about the plan: say what to change (what runs first, what in parallel, which pane) and the model answers and may revise it. */
function DiscussBox({ chat, working, onSent, onError }: { chat: { from: "you" | "plan"; text: string }[]; working: boolean; onSent: () => void; onError: (m: string) => void }) {
  const [text, setText] = useState("");
  const send = async () => {
    const message = text.trim();
    if (!message) return;
    try {
      await post("/api/monitor/plan/discuss", { message });
      setText("");
      onSent();
    } catch (err) {
      onError((err as Error).message);
    }
  };
  return (
    <section className="mon-talk" aria-label="Talk about the plan">
      <h3>Talk about the plan</h3>
      {chat.length > 0 && (
        <ol className="mon-chat">
          {chat.map((t, i) => <li key={i} className={t.from}><small>{t.from === "you" ? "You" : "Plan"}</small><span>{t.text}</span></li>)}
        </ol>
      )}
      <textarea aria-label="What to change in the plan" rows={3} maxLength={1000} placeholder="e.g. run the API tasks first, then the web tasks in parallel on the web pane" value={text} disabled={working} onChange={(e) => setText(e.target.value)} />
      <div className="actions"><button className="primary" data-track="Monitor discuss" disabled={working || !text.trim()} onClick={() => void send()}>{working ? "Thinking…" : "Send"}</button></div>
    </section>
  );
}

function PlanSection({ panes }: { panes: MonPane[] }) {
  const [fast, setFast] = useState(false);
  const plan = usePoll<PlanData>("/api/monitor/plan", fast ? 3000 : 30_000);
  const [error, setError] = useState<string | null>(null);
  const auto = plan.data?.auto;
  const autoOn = auto?.state === "planning" || auto?.state === "running";
  const working = plan.data?.status.state === "working";
  useEffect(() => setFast(working || autoOn), [working, autoOn]);
  const [form, setForm] = useState<PlanData["settings"] | null>(null);
  const [saved, setSaved] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    if (plan.data && !form) setForm(plan.data.settings);
  }, [plan.data, form]);

  // The model is saved with the other settings, so a tap on Plan now or Auto uses what is typed without a separate Save.
  const keepModel = async () => {
    if (form && plan.data && form.model.trim() !== plan.data.settings.model) await post("/api/monitor/settings", form);
  };
  const now = async () => {
    setError(null);
    try {
      await keepModel();
      await post("/api/monitor/plan");
      plan.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const runAuto = async (action: "start" | "stop") => {
    setError(null);
    try {
      if (action === "start") await keepModel();
      await post("/api/monitor/auto", { action });
    } catch (err) {
      setError((err as Error).message);
    }
    plan.reload();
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
  const edit: EditLine = async (index, change) => {
    setError(null);
    try {
      await post("/api/monitor/plan/line", { index, ...change });
    } catch (err) {
      setError((err as Error).message);
    }
    plan.reload();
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
  const total = p ? p.lines.reduce((n, l) => n + (l.skip ? 0 : l.minutes), 0) : 0;
  const status = plan.data?.status;
  return (
    <section className="mon-section" aria-label="Plan">
      <h2>{p ? `Plan for ${dayLabel(p.for)}` : "Plan"}</h2>
      {p && <p className="muted">{p.lines.length} task{p.lines.length === 1 ? "" : "s"}, {hoursLabel(total)}, made {timeAgo(p.madeAt)}{p.model !== undefined && <> by <strong>{p.model || "omp's default model"}</strong></>}</p>}
      {p?.summary && <p>{p.summary}</p>}
      {!p && !working && <p className="muted">No plan yet. It is written each day at {plan.data?.settings.time ?? "17:30"}, or tap Plan now.</p>}
      {working && <p className="muted" role="status">Writing the plan…</p>}
      {status?.state === "failed" && <div className="error" role="alert">{status.error}</div>}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions">
        <button className="primary" data-track="Monitor plan now" disabled={working || autoOn} onClick={() => void now()}>{p ? "Plan again" : "Plan now"}</button>
        {autoOn ? (
          <button data-track="Monitor auto stop" onClick={() => void runAuto("stop")}>Stop auto run</button>
        ) : (
          <button data-track="Monitor auto start" disabled={working} onClick={() => void runAuto("start")}>Plan and run automatically</button>
        )}
        {form && <button aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>Plan settings {settingsOpen ? "\u25b4" : "\u25be"}</button>}
      </div>
      {settingsOpen && form && (
        <div className="mon-settings">
          <PaneScope panes={panes} chosen={plan.data?.settings.paneIds ?? null} onChange={(ids) => void choose(ids)} />
          <ModelField label="Plan with (optional)" placeholder="omp's own default" withAgy value={form.model} onChange={(v) => { setSaved(false); setForm({ ...form, model: v }); }} disabled={working || autoOn} hint="The model that writes the plan and answers the talk below, used for Plan now, Auto and the daily plan. Pick agy/… to ask agy instead of omp. If the plan could not be read, try another." />
          <label><input type="checkbox" checked={form.enabled} onChange={(e) => { setSaved(false); setForm({ ...form, enabled: e.target.checked }); }} /> Write it every day</label>
          <label>At <input type="time" value={form.time} onChange={(e) => { setSaved(false); setForm({ ...form, time: e.target.value }); }} /></label>
          <label><input type="checkbox" checked={form.notify} onChange={(e) => { setSaved(false); setForm({ ...form, notify: e.target.checked }); }} /> Notify me when it is ready</label>
          <div className="actions"><button onClick={() => void save()}>Save</button><button onClick={() => setSettingsOpen(false)}>Close</button>{saved && <small className="ok">Saved.</small>}</div>
        </div>
      )}
      <p className="muted">Plan now, then Send each pane yourself, or run it automatically: it stops with a notification if a pane waits or a quota drops below 20%.</p>
      {auto?.state === "planning" && <p className="muted" role="status">Auto run: writing the plan…</p>}
      {auto?.state === "running" && <p role="status">Auto run: stage {auto.stage} is going.</p>}
      {auto?.state === "stopped" && <div className="error" role="status">Auto run stopped. {auto.message}</div>}
      {auto?.state === "done" && <p className="ok" role="status">Auto run finished. {auto.message}</p>}
      {p && (
        <ol className="mon-stages" aria-label="Run order">
          {stageRuns(p.lines).map((s) => (
            <li key={s.stage}><strong>{s.stage === 1 ? "First" : `Stage ${s.stage}`}</strong> {s.tasks} task{s.tasks === 1 ? "" : "s"}{s.panes > 1 ? `, together on ${s.panes} panes` : ""} · {hoursLabel(s.minutes)}</li>
          ))}
        </ol>
      )}
      {p && planByPane(p.lines).map((g) => <WorkCard key={g.paneId ?? "none"} g={g} day={p.for} panes={panes} stages={Math.min(9, Math.max(...p.lines.map(stageNo)) + 1)} edit={edit} />)}
      {p && <DiscussBox chat={p.chat ?? []} working={working || autoOn} onSent={plan.reload} onError={setError} />}
    </section>
  );
}

/** The one place for the whole day: every pane's workload by project, the boards, resources, tokens and quota, the issues to settle today, and tomorrow's plan. */
export function Monitor() {
  const app = useBarInsets();
  const place = useScrollPlace("monitor");
  const mon = usePoll<MonitorData>("/api/monitor", 10_000);
  const d = mon.data;
  const live = usePoll<Pane[]>("/api/panes", 10_000);
  const working = d?.panes.filter((p) => p.status === "working").length ?? 0;
  const waiting = d?.panes.filter((p) => p.status === "attention").length ?? 0;
  return (
    <div className="app floating" ref={app}>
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
                <button key={n} className="mon-issue" data-track="Open a monitor issue" onClick={() => go(paneHash(i.paneId!))}>{text}</button>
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
                  {d.panes.filter((p) => p.folder === pr.project).map((p) => <PaneRow key={p.paneId} p={p} live={live.data?.find((x) => x.paneId === p.paneId)} />)}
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
