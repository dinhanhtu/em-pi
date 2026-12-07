import { useState } from "react";
import { get } from "../api.ts";
import { contextLabel, contextPercent, contextTone } from "../logic.ts";
import { ResumeButton } from "./ResumeButton.tsx";

interface RunSession { step: string; status: string; id: string; title: string; needsYou: string | null; context?: { tokens: number; window: number | null } | null }

/** The agent sessions a run's steps started, fetched when asked for. A session can be read here, or resumed in a pane to answer what it was refused. */
export function StepSessions({ routine, runKey }: { routine: string; runKey: string }) {
  const [list, setList] = useState<RunSession[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setList((await get<{ sessions: RunSession[] }>(`/api/routines/${encodeURIComponent(routine)}/sessions?key=${encodeURIComponent(runKey)}`)).sessions);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button disabled={busy} onClick={() => void load()} style={{ minHeight: 44 }}>{busy ? "Loading…" : list ? "Reload sessions" : "Show sessions"}</button>
      {error && <div className="error" role="alert">{error}</div>}
      {list?.length === 0 && <div className="sub">No step left an agent session.</div>}
      {list?.map((s) => (
        <div key={s.id} className="card">
          <div className="sub">{s.step} · {s.status}</div>
          <div className="project">{s.title}</div>
          {s.context && <div className={`sub ctx ${contextTone(contextPercent(s.context) ?? 0)}`}>Context {contextLabel(s.context)}</div>}
          {s.needsYou && <div className="live-note stuck" role="status">Needs your OK: {s.needsYou}</div>}
          <div className="actions">
            <a className="chip-btn" href={`#/session/${encodeURIComponent(s.id)}`} style={{ minHeight: 44 }}>Open</a>
            <ResumeButton id={s.id} onError={setError} onAsk={() => {}} />
          </div>
        </div>
      ))}
    </div>
  );
}
