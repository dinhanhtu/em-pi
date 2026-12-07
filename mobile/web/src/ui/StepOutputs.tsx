import { useState } from "react";
import { get } from "../api.ts";
import { fullText } from "./fullText.ts";

interface StepOutput { id: string; status: string; text: string; truncated: boolean }

/** What a run's steps printed, fetched when asked for: the polled list carries no output. */
export function StepOutputs({ routine, runKey }: { routine: string; runKey: string }) {
  const [steps, setSteps] = useState<StepOutput[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setSteps((await get<{ steps: StepOutput[] }>(`/api/routines/${encodeURIComponent(routine)}/output?key=${encodeURIComponent(runKey)}`)).steps);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <button disabled={busy} onClick={() => void load()} style={{ minHeight: 44 }}>{busy ? "Loading…" : steps ? "Reload output" : "Show output"}</button>
      {error && <div className="error" role="alert">{error}</div>}
      {steps?.length === 0 && <div className="sub">No step printed anything.</div>}
      {steps?.map((s) => (
        <div key={s.id}>
          <div className="sub">{s.id} · {s.status}{s.truncated ? " · last part" : ""}</div>
          <pre className="prompt" style={{ ...fullText, fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{s.text}</pre>
        </div>
      ))}
    </div>
  );
}
