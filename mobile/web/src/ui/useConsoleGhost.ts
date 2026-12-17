import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { get } from "../api.ts";

const DEBOUNCE_MS = 80;

/**
 * Inline ghost text for the Console input, completing the line from the host's shell history. `rest` is what would be added;
 * it is empty unless the caret is at the end of a non-empty line that a history command continues. Accepting only fills the input.
 */
export function useConsoleGhost(line: string, enabled: boolean, field: RefObject<HTMLInputElement | null>, accept: (command: string) => void) {
  const [hit, setHit] = useState<string | null>(null); // the whole command suggested for what was typed
  const [atEnd, setAtEnd] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null); // the line Escape was pressed on
  const overlay = useRef<HTMLDivElement>(null);

  const sync = useCallback(() => {
    const el = field.current;
    setAtEnd(!!el && el.selectionStart === el.selectionEnd && el.selectionEnd === el.value.length);
    if (el && overlay.current) overlay.current.scrollLeft = el.scrollLeft;
  }, [field]);

  // put() moves the caret one frame after the render; reading it a frame later sees where it ended up.
  useLayoutEffect(() => {
    sync();
    const frame = requestAnimationFrame(sync);
    return () => cancelAnimationFrame(frame);
  }, [line, sync]);

  const asking = enabled && atEnd && line.length > 0;
  useEffect(() => {
    if (!asking) return setHit(null);
    const ctl = new AbortController();
    const timer = setTimeout(() => {
      get<{ commands: string[] }>(`/api/console/history?prefix=${encodeURIComponent(line)}&limit=1`, ctl.signal).then(
        (r) => setHit(r.commands[0] ?? null),
        () => { if (!ctl.signal.aborted) setHit(null); },
      );
    }, DEBOUNCE_MS);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [asking, line]);

  // An answer for a shorter line still holds while it continues the longer one, so typing on along it does not blink.
  const rest = asking && hit && hit.length > line.length && hit.startsWith(line) && dismissed !== line ? hit.slice(line.length) : "";
  const take = () => { if (hit && rest) accept(hit); };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!rest || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Tab" || e.key === "ArrowRight" || e.key === "End") {
      e.preventDefault();
      take();
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDismissed(line);
    }
  };

  return { rest, take, sync, onKeyDown, overlay };
}
