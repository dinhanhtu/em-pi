import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface Asking {
  question: string;
  /** A fixed short name of the action, for the dialog's label and the usage log ("clear the screen"). */
  action: string;
}

/**
 * A question with Yes and No, drawn in the page: window.confirm is silent in the Android app's WebView (it answers
 * false without showing anything) and missing in a headless browser, so every button that asked first did nothing
 * at all on the phone. `ask` resolves true on Yes, and false on No, on the backdrop, on Escape, and when the box's
 * owner unmounts with the question still open.
 */
export function useAsk() {
  const [asking, setAsking] = useState<Asking | null>(null);
  const settle = useRef<(ok: boolean) => void>(() => {});
  const ask = useCallback((question: string, action: string) => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    settle.current = resolve;
    setAsking({ question, action });
    return promise;
  }, []);
  const answer = (ok: boolean) => {
    const done = settle.current;
    settle.current = () => {};
    setAsking(null);
    done(ok);
  };
  useEffect(() => () => settle.current(false), []);
  useEffect(() => {
    if (!asking) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [asking]);
  const node = asking ? (
    <div className="ask-backdrop" onClick={() => answer(false)}>
      <div
        className="ask-box"
        role="dialog"
        aria-modal="true"
        aria-label={asking.action}
        tabIndex={-1}
        ref={(el) => el?.focus()}
        onClick={(e) => e.stopPropagation()}
      >
        <p>{asking.question}</p>
        <div className="ask-actions">
          <button data-track={`No, ${asking.action}`} onClick={() => answer(false)}>No</button>
          <button className="primary" data-track={`Yes, ${asking.action}`} onClick={() => answer(true)}>Yes</button>
        </div>
      </div>
    </div>
  ) : null;
  return { ask, node: node && createPortal(node, document.body) };
}
