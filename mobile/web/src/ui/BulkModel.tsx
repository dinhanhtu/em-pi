import { useState, type ReactNode } from "react";
import { post } from "../api.ts";
import { paneTitle } from "../logic.ts";
import { isModelName, MODEL_NAME_RULE } from "../modelLogic.ts";
import type { Pane } from "../types.ts";
import { ModelField } from "./ModelField.tsx";

type Result = { paneId: string; ok: true } | { paneId: string; ok: false; error: string; status: number };

/**
 * One model for every pane the list shows: moving panes off a spent plan was the same pick typed into one pane after
 * another. The server types `/model <name>` into each and answers per pane; a pane that is working is left alone.
 * The chip goes in a scrolling row of chips; the box and the result are wider than a chip, so they come apart as `panel`
 * to sit below that row.
 */
export function useBulkModel(panes: Pane[], onDone: () => void): { chip: ReactNode; panel: ReactNode } {
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState("");
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const run = async () => {
    if (!isModelName(wanted.trim())) { setSummary(MODEL_NAME_RULE); return; }
    setRunning(true);
    setSummary(null);
    try {
      const { results } = await post<{ results: Result[] }>("/api/panes/model", { model: wanted.trim(), panes: panes.map((p) => p.paneId) });
      const changed = results.filter((r) => r.ok).length;
      const busy = results.filter((r) => !r.ok && r.status === 409).length;
      const refused = results.flatMap((r) => (r.ok || r.status === 409 ? [] : [`${paneTitle(panes.find((p) => p.paneId === r.paneId)!)}: ${r.error}`]));
      const parts = [`Model changed on ${changed} of ${results.length} ${results.length === 1 ? "pane" : "panes"}`];
      if (busy > 0) parts.push(`${busy} working, left alone`);
      parts.push(...refused);
      setSummary(parts.join(" · "));
      setOpen(false);
      onDone();
    } catch (err) {
      setSummary((err as Error).message);
    } finally {
      setRunning(false);
    }
  };
  const chip = (
    <button className="chip-btn" data-track="Open the model box for listed panes" aria-pressed={open} onClick={() => setOpen(!open)} title="Types /model <name> into every pane listed here; a pane that is working is left alone.">Model · {panes.length}</button>
  );
  const panel = (
    <>
      {open && (
        <section className="card" aria-label="One model for every listed pane" style={{ width: "100%" }}>
          {panes.map((p) => <div key={p.paneId} className="sub" style={{ whiteSpace: "normal" }}>{paneTitle(p)}</div>)}
          <ModelField label="Model for these panes" placeholder="their model now" value={wanted} onChange={setWanted} disabled={running} hint="Typed as /model <name> in each pane listed here. A pane that is working keeps its model: change it once idle." />
          {summary && <div className="error" role="alert">{summary}</div>}
          <div className="actions">
            <button className="primary" data-track="Change model on listed panes" disabled={running || !wanted.trim()} onClick={() => void run()}>
              {running ? "Changing…" : `Change it on ${panes.length} ${panes.length === 1 ? "pane" : "panes"}`}
            </button>
            <button onClick={() => setOpen(false)} disabled={running}>Cancel</button>
          </div>
        </section>
      )}
      {summary && !open && <div className="notice" role="status" style={{ width: "100%" }}>{summary}</div>}
    </>
  );
  return { chip, panel };
}
