import { useState } from "react";
import { post } from "../api.ts";
import { answerError, answerLabel, askedLabel, expiresLabel, isAckGate, isApproveGate } from "../gateLogic.ts";
import { go } from "../router.ts";
import type { GateItem } from "../types.ts";
import { OutputText } from "./RichText.tsx";

function StewardGateCard({ gate, onAnswered }: { gate: GateItem; onAnswered: () => void }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const quick = isApproveGate(gate) || isAckGate(gate);
  const meta = [gate.routine, askedLabel(gate), expiresLabel(gate)].filter(Boolean).join(" \u00b7 ");

  const submit = async (id: string) => {
    setBusy(true);
    setSent(id);
    setError(null);
    try {
      await post(`/api/gates/${encodeURIComponent(gate.id)}/answer`, { selected: [id] });
      onAnswered();
    } catch (err) {
      const refusal = answerError((err as Error).message);
      setError(refusal.text);
      setGone(refusal.gone);
      setBusy(false);
      setSent(null);
    }
  };

  return (
    <div className="card" style={{ marginTop: 8 }}>
      <div className="project">{gate.title}</div>
      {meta && <div className="sub">{meta}</div>}
      {gate.body && <OutputText text={gate.body} />}
      {error && <div className="error" role="alert" style={{ marginTop: 6 }}>{error}</div>}
      {!gone && (
        quick ? (
          <div className="actions">
            {gate.options.map((o) => (
              <button
                key={o.id}
                data-track="Answer"
                disabled={busy}
                onClick={() => void submit(o.id)}
                style={{ minHeight: 40 }}
              >
                {answerLabel(o.label, o.id, sent)}
              </button>
            ))}
          </div>
        ) : (
          <div className="actions">
            <button data-track="Open Inbox" onClick={() => go("#/inbox")} style={{ minHeight: 40 }}>
              Open in Inbox
            </button>
          </div>
        )
      )}
    </div>
  );
}

/** Pending /api/gates requests shown inline inside the steward sheet for 1-tap approve/deny. */
export function StewardGates({ gates, onAnswered }: { gates: GateItem[]; onAnswered: () => void }) {
  if (gates.length === 0) return null;
  return (
    <div className="steward-gates" aria-label="Pending approvals">
      {gates.map((g) => (
        <StewardGateCard key={g.id} gate={g} onAnswered={onAnswered} />
      ))}
    </div>
  );
}
