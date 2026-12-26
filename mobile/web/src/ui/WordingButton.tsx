import { useState } from "react";
import { canUndo, rewordDraft } from "../wordingLogic.ts";
import { WordingIcon } from "./icons.tsx";
import "./wording.css";

/**
 * Rewords the message in the box through the computer's wording helper. After a rewrite the same button puts the
 * original back until the person edits; a helper that fails leaves the draft alone and says why.
 */
export function WordingButton({ text, onText, disabled, onError }: { text: string; onText: (t: string) => void; disabled?: boolean; onError: (why: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ before: string; after: string } | null>(null);
  if (!text.trim()) return null;
  const undo = canUndo(text, done);
  const tap = async () => {
    if (undo && done) {
      onText(done.before);
      setDone(null);
      return;
    }
    setBusy(true);
    try {
      const after = await rewordDraft(text);
      if (after !== text) {
        setDone({ before: text, after });
        onText(after);
      } else onError("Wording suggests no change.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Wording failed.");
    } finally {
      setBusy(false);
    }
  };
  const label = undo ? "Undo wording" : "Improve wording";
  return (
    <button type="button" className={`wording-btn${busy ? " busy" : ""}${undo ? " undo" : ""}`} aria-label={label} title={label} disabled={disabled || busy} onClick={() => void tap()}>
      <WordingIcon />
    </button>
  );
}
