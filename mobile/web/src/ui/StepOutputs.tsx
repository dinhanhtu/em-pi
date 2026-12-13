import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { sessionGone } from "../logic.ts";
import { useStoredFlag } from "../hooks.ts";
import { OutputText } from "./RichText.tsx";

export interface StepOutput { id: string; status: string; text: string; truncated: boolean }

/** What a run's steps printed, fetched when asked for: the polled list carries no output. An output you opened is remembered per phone and run, so coming back fetches it at once instead of asking again; a run whose output file is gone says so and stops asking. */
export function StepOutputs({ routine, runKey }: { routine: string; runKey: string }) {
  const [held, setHeld] = useStoredFlag(`em-pi.inbox.${routine}.run.${runKey}.output`, false);
  const [steps, setSteps] = useState<StepOutput[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setSteps((await get<{ steps: StepOutput[] }>(`/api/routines/${encodeURIComponent(routine)}/output?key=${encodeURIComponent(runKey)}`)).steps);
    } catch (err) {
      // A run whose output file was dropped will not get it back: the kept open goes with it, so a later visit stops fetching.
      if (sessionGone(err)) { setGone(true); setHeld(false); }
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // An output left open is fetched at once, not on the toggle that already happened.
  useEffect(() => {
    if (held && !steps) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held]);

  if (gone) return <div className="sub">That run's output is gone.</div>;
  if (!held) return <button onClick={() => setHeld(true)} style={{ minHeight: 44 }}>Show output</button>;
  return (
    <div>
      <div className="actions" role="group" aria-label="Run output">
        <button onClick={() => setHeld(false)} style={{ minHeight: 44 }}>Hide output</button>
        <button disabled={busy} onClick={() => void load()} style={{ minHeight: 44 }}>{busy ? "Loading…" : steps ? "Reload output" : "Load output"}</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {steps?.length === 0 && <div className="sub">No step printed anything.</div>}
      {steps?.map((s) => (
        <div key={s.id}>
          <div className="sub">{s.id} · {s.status}{s.truncated ? " · last part" : ""}</div>
          <OutputText text={s.text} />
        </div>
      ))}
    </div>
  );
}
