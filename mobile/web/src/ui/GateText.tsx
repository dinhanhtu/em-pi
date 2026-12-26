import { useId, useState } from "react";
import { post } from "../api.ts";
import { answerError, textHint, textMax, textValid } from "../gateLogic.ts";
import type { GateItem } from "../types.ts";
import { GhostTextarea } from "./GhostTextarea.tsx";
import { WordingRow } from "./WordingButton.tsx";

/** A question answered by typing: a labelled box with its limits written under it, sent as one answer. */
export function GateText({ gate, onAnswered }: { gate: GateItem; onAnswered: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const field = useId();
  const hint = useId();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !textValid(gate, text)) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/api/gates/${encodeURIComponent(gate.id)}/answer`, { text });
      onAnswered();
    } catch (err) {
      const refusal = answerError((err as Error).message);
      setError(refusal.text);
      setGone(refusal.gone);
      setBusy(false);
    }
  };

  if (gone) return <div className="error" role="alert" style={{ marginTop: 8 }}>{error}</div>;

  return (
    <form onSubmit={(e) => void submit(e)} style={{ marginTop: 10 }}>
      <label htmlFor={field}>Your answer</label>
      <GhostTextarea
        id={field}
        value={text}
        onValue={setText}
        placeholder={gate.placeholder}
        maxLength={textMax(gate)}
        minLength={gate.min}
        required={gate.min > 0}
        autoComplete="off"
        aria-describedby={hint}
        rows={3}
        style={{ display: "block", width: "100%", marginTop: 6, boxSizing: "border-box" }}
      />
      <WordingRow text={text} onText={setText} disabled={busy} onError={setError} maxLength={textMax(gate)} />
      <div id={hint} className="sub">{textHint(gate, text)}</div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions">
        <button type="submit" disabled={busy || !textValid(gate, text)} style={{ minHeight: 44 }}>Send</button>
      </div>
    </form>
  );
}
