import { useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { useStoredChoice } from "../hooks.ts";
import { applyIssue, canUndo, checkDraftText, rewordDraft, stillThere } from "../wordingLogic.ts";
import { DEFAULT_TONE, TONES, type Tone, type WordingIssue } from "../wordingTones.ts";
import { WordingIcon } from "./icons.tsx";
import "./wording.css";

/**
 * Rewords the message in the box through the computer's wording helper. The button opens a menu of tones (the last one
 * used is marked) and Check; while the box still holds the rewrite the menu also offers to put the original back. Check,
 * or Ctrl-G while the box has focus, lists what `wording --check` finds as "words → fix" rows; a tap puts that fix in.
 * A helper that fails leaves the draft alone and says why.
 */
export function WordingButton({ text, onText, disabled, onError, maxLength }: { text: string; onText: (t: string) => void; disabled?: boolean; onError: (why: string) => void; maxLength?: number }) {
  const [tone, setTone] = useStoredChoice<Tone>("wording-tone", TONES, DEFAULT_TONE);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ before: string; after: string } | null>(null);
  const [found, setFound] = useState<WordingIssue[] | null>(null);
  const [listed, setListed] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const latest = useRef({ text, busy, disabled, check: () => {} });
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const box = document.activeElement;
      const { text: now, busy: working, disabled: off, check: run } = latest.current;
      // Only the box this button belongs to: the focused field holds exactly this button's text.
      if (!(e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === "g") || !(box instanceof HTMLTextAreaElement || box instanceof HTMLInputElement) || box.value !== now || !now.trim() || working || off) return;
      e.preventDefault();
      run();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const issues = found ? stillThere(found, text) : [];
  const check = async () => {
    setOpen(false);
    setBusy(true);
    try {
      const all = await checkDraftText(post, text);
      setFound(all);
      setListed(true);
      if (all.length) setOpen(true);
      else onError("Wording found nothing to fix.");
    } catch (e) {
      onError(e instanceof Error ? e.message : "Wording failed.");
    } finally {
      setBusy(false);
    }
  };
  latest.current = { text, busy, disabled, check: () => void check() };
  const fix = (i: WordingIssue) => {
    const after = applyIssue(text, i);
    if (after === null) return;
    if (maxLength !== undefined && after.length > maxLength) { onError(`That fix puts the text over the ${maxLength}-character limit of this box.`); return; }
    setDone({ before: text, after });
    onText(after);
    if (stillThere(issues.filter((x) => x !== i), after).length === 0) setOpen(false);
  };
  if (!text.trim()) return null;
  const undo = canUndo(text, done);
  const listing = open && listed && issues.length > 0;
  const reword = async (t: Tone, language?: string) => {
    setOpen(false);
    setTone(t);
    setBusy(true);
    try {
      const after = await rewordDraft(post, text, t, language);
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
      <button type="button" className={`wording-btn${busy ? " busy" : ""}${undo ? " undo" : ""}`} aria-label="Improve wording" aria-expanded={open} title="Improve wording" disabled={disabled || busy} onClick={() => { setListed(false); setOpen(!open); }}>
        <WordingIcon />
      </button>
      {open && (
        <div className={`wording-menu${listing ? " wording-issues" : ""}`} role="menu">
          {undo && done && <button type="button" role="menuitem" className="wording-undo" onClick={() => { onText(done.before); setDone(null); setOpen(false); }}>Undo</button>}
          {listing
            ? issues.map((i) => <button key={`${i.original}>${i.suggestion}`} type="button" role="menuitem" title={i.reason} onClick={() => fix(i)}><b>{i.severity || "issue"}</b> {i.original} → {i.suggestion}</button>)
            : <>
              {TONES.map((t) => <button key={t} type="button" role="menuitem" className={t === tone ? "on" : ""} onClick={() => void reword(t)}>{t}</button>)}
              <button type="button" role="menuitem" className="wording-en" onClick={() => void reword(tone, "English")}>to English</button>
              <button type="button" role="menuitem" className="wording-check" onClick={() => void check()}>check</button>
            </>}
        </div>
      )}
    </span>
  );
}

/** The button for a box that has no mic cluster of its own: its own right-aligned line under the box, empty until there is text. */
export function WordingRow(props: Parameters<typeof WordingButton>[0]) {
  return <div className="wording-row"><WordingButton {...props} /></div>;
}
