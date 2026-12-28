import { useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { useStoredChoice } from "../hooks.ts";
import { canUndo, rewordDraft } from "../wordingLogic.ts";
import { DEFAULT_TONE, TONES, type Tone } from "../wordingTones.ts";
import { WordingIcon } from "./icons.tsx";
import "./wording.css";

/**
 * Rewords the message in the box through the computer's wording helper. The button opens a menu of tones (the last one
 * used is marked); while the box still holds the rewrite the menu also offers to put the original back. A helper that
 * fails leaves the draft alone and says why.
 */
export function WordingButton({ text, onText, disabled, onError, maxLength }: { text: string; onText: (t: string) => void; disabled?: boolean; onError: (why: string) => void; maxLength?: number }) {
  const [tone, setTone] = useStoredChoice<Tone>("wording-tone", TONES, DEFAULT_TONE);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ before: string; after: string } | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!text.trim()) return null;
  const undo = canUndo(text, done);
  const reword = async (t: Tone) => {
    setOpen(false);
    setTone(t);
    setBusy(true);
    try {
      const after = await rewordDraft(post, text, t);
      if (maxLength !== undefined && after.length > maxLength) onError(`The reworded text is over the ${maxLength}-character limit of this box.`);
      else if (after !== text) {
        setDone({ before: text, after });
        onText(after);
      } else onError("Wording suggests no change.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Wording failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="wording" ref={root}>
      <button type="button" className={`wording-btn${busy ? " busy" : ""}${undo ? " undo" : ""}`} aria-label="Improve wording" aria-expanded={open} title="Improve wording" disabled={disabled || busy} onClick={() => setOpen(!open)}>
        <WordingIcon />
      </button>
      {open && (
        <div className="wording-menu" role="menu">
          {undo && done && <button type="button" role="menuitem" className="wording-undo" onClick={() => { onText(done.before); setDone(null); setOpen(false); }}>Undo</button>}
          {TONES.map((t) => <button key={t} type="button" role="menuitem" className={t === tone ? "on" : ""} onClick={() => void reword(t)}>{t}</button>)}
        </div>
      )}
    </span>
  );
}

/** The button for a box that has no mic cluster of its own: its own right-aligned line under the box, empty until there is text. */
export function WordingRow(props: Parameters<typeof WordingButton>[0]) {
  return <div className="wording-row"><WordingButton {...props} /></div>;
}
