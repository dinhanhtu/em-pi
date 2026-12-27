import { useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { whenIdle } from "../idleRetry.ts";
import { shortModel } from "../logic.ts";
import { isModelName, MODEL_NAME_RULE } from "../modelLogic.ts";
import type { PaneAccount } from "../types.ts";
import { ModelField } from "./ModelField.tsx";

/**
 * The pane's model, shut as one button naming it; a tap opens the box. The change is typed into the pane as `/model <name>`, and a
 * busy agent is waited out (a retry every 4 s for up to 10 minutes) because the server only types into an idle one.
 */
export function PaneModel({ paneId }: { paneId: string }) {
  const { data } = usePoll<PaneAccount>(`/api/panes/${encodeURIComponent(paneId)}/account`, 30000);
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState("");
  const [pending, setPending] = useState<"posting" | "waiting" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef(false);
  useEffect(() => () => void (stop.current = true), []);
  const model = data?.context?.model;
  if (!open) {
    return (
      <button data-track="Open the model box" title="Types /model <name> in this pane when the agent is idle: it waits for the run to end." onClick={() => { setWanted(model ?? ""); setOpen(true); }}>
        {model ? `Model: ${shortModel(model)}` : "Change model"}
      </button>
    );
  }
  const change = async () => {
    if (pending === "waiting") { stop.current = true; return; } // a second tap cancels the wait
    if (pending) return;
    if (!isModelName(wanted.trim())) { setError(MODEL_NAME_RULE); return; }
    stop.current = false;
    setPending("posting");
    setError(null);
    try {
      const end = await whenIdle(() => post(`/api/panes/${encodeURIComponent(paneId)}/model`, { model: wanted.trim() }), { stopped: () => stop.current, onWaiting: () => setPending("waiting") });
      if (end === "done") setOpen(false);
      else if (end === "gave up") setError("The agent stayed busy for 10 minutes: tap Change model again when it is idle.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(null);
    }
  };
  return (
    <div className="pane-model">
      <ModelField label="Model for this pane" placeholder="its model now" value={wanted} onChange={setWanted} disabled={pending !== null} hint="Typed as /model <name>: omp takes a listed name, claude takes sonnet, opus or haiku." />
      <div className="actions">
        <button className="primary" data-track="Change model" disabled={pending === "posting" || !wanted.trim()} onClick={() => void change()}>
          {pending === "waiting" ? "Waiting for the agent… tap to cancel" : pending === "posting" ? "Changing…" : "Change model"}
        </button>
        <button onClick={() => { stop.current = true; setOpen(false); }}>Cancel</button>
      </div>
      {error && <div className="pane-account-note pane-account-error" role="alert">{error}</div>}
    </div>
  );
}
