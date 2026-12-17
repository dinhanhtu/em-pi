import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import type { GhostSource } from "./ghostList.ts";

const DEBOUNCE_MS = 80;

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * Inline ghost text for a text field, completing the line from `source`. `rest` is what would be added; it is empty unless the
 * caret is at the end of a non-empty single line that a suggestion continues. Accepting only fills the field (`accept`).
 * Render it with GhostLayer, next to the field inside one positioned parent.
 */
export function useGhost(line: string, enabled: boolean, field: RefObject<Field | null>, source: GhostSource, accept: (text: string) => void) {
  const [hit, setHit] = useState<string | null>(null); // the whole text suggested for what was typed
  const [atEnd, setAtEnd] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null); // the line Escape was pressed on
  const [clipped, setClipped] = useState(false); // a textarea line that would wrap: no room for ghost text beside it
  const [composing, setComposing] = useState(false); // an IME is mid-word: the field holds text that is not final yet
  const overlay = useRef<HTMLDivElement>(null);
  const latest = useRef(source);
  latest.current = source;

  const sync = useCallback(() => {
    const el = field.current;
    const o = overlay.current;
    setAtEnd(!!el && el.selectionStart === el.selectionEnd && el.selectionEnd === el.value.length);
    if (!el || !o) return;
    // The overlay copies the field's own type and box so the ghost lines up after the typed text, whatever field this is.
    const cs = getComputedStyle(el);
    const pad = (side: "Top" | "Right" | "Bottom" | "Left") => `calc(${cs[`padding${side}`]} + ${cs[`border${side}Width`]})`;
    Object.assign(o.style, {
      fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, letterSpacing: cs.letterSpacing, lineHeight: cs.lineHeight,
      padding: `${pad("Top")} ${pad("Right")} ${pad("Bottom")} ${pad("Left")}`,
      clipPath: `inset(0 ${pad("Right")} 0 0)`, // the field's own text stops at its padding too (a clear button sits there)
      alignItems: el instanceof HTMLTextAreaElement ? "flex-start" : "center",
    });
    o.scrollLeft = el.scrollLeft;
  }, [field]);

  // put() moves the caret one frame after the render; reading it a frame later sees where it ended up.
  useLayoutEffect(() => {
    sync();
    const frame = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(frame);
  }, [line, sync]);

  // Escape hides the suggestion for that line only: edit the line and back and it may return.
  useEffect(() => setDismissed((d) => (d !== null && d !== line ? null : d)), [line]);

  useEffect(() => {
    const el = field.current;
    if (!el) return;
    const on = () => setComposing(true);
    const off = () => setComposing(false);
    el.addEventListener("compositionstart", on);
    el.addEventListener("compositionend", off);
    return () => { el.removeEventListener("compositionstart", on); el.removeEventListener("compositionend", off); };
  }, [field]);

  const asking = enabled && !composing && atEnd && line.length > 0 && !line.includes("\n");
  useEffect(() => {
    if (!asking) return setHit(null);
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      latest.current(line, ctl.signal).then(setHit, () => { if (!ctl.signal.aborted) setHit(null); });
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [asking, line]);

  // An answer for a shorter line still holds while it continues the longer one, so typing on along it does not blink.
  // The match ignores case (file names): the ghost shows the candidate's tail after what was typed, and accepting
  // replaces the typed text with the whole candidate, so its own capitals win.
  const rest = asking && hit && hit.length > line.length && hit.toLowerCase().startsWith(line.toLowerCase()) && dismissed !== line ? hit.slice(line.length) : "";

  useLayoutEffect(() => {
    const el = field.current;
    const o = overlay.current;
    if (!rest || !(el instanceof HTMLTextAreaElement) || !o) return setClipped(false);
    const cs = getComputedStyle(el);
    const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    setClipped(Array.from(o.children).reduce((w, c) => w + (c as HTMLElement).offsetWidth, 0) > room);
  }, [line, rest, field]);

  const usable = rest !== "" && !clipped;
  const take = () => { if (hit && usable) accept(hit); };

  const onKeyDown = (e: KeyboardEvent<Field>) => {
    if (!usable || e.nativeEvent.isComposing || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Tab" || e.key === "ArrowRight" || e.key === "End") {
      e.preventDefault();
      take();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDismissed(line);
    }
  };

  return { rest, clipped, take, sync, onKeyDown, overlay };
}

export type Ghost = ReturnType<typeof useGhost>;
