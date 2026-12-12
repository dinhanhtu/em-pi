import { useState } from "react";
import { post } from "../api.ts";
import { answerEach, answerError } from "../gateLogic.ts";
import type { GateItem } from "../types.ts";

/** One button for several open questions that only need an OK. */
export function AckAll({ gates, onDone }: { gates: GateItem[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The refusal stays after the list shrinks below two, or it would vanish with the button.
  if (gates.length < 2 && !error) return null;
  const run = async () => {
    setBusy(true);
    setError(null);
    const failed = await answerEach(gates.map((g) => g.id), (id) => post(`/api/gates/${encodeURIComponent(id)}/answer`, { selected: ["ok"] }));
    setError(failed === null ? null : answerError(failed).text);
    setBusy(false);
    onDone();
  };
  return (
    <div className="actions">
      {gates.length >= 2 && (
        <button data-track="OK all" disabled={busy} onClick={() => void run()} style={{ minHeight: 44 }}>{busy ? "Sending…" : `OK all ${gates.length}`}</button>
      )}
      {error && <div className="error" role="alert" style={{ flexBasis: "100%" }}>{error}</div>}
    </div>
  );
}
