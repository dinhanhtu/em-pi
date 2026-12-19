import { useEffect, useRef, useState, type ReactNode } from "react";
import { get } from "../api.ts";
import { copyText } from "../clipboard.ts";

interface Exported {
  text: string;
  messages: number;
  complete: boolean;
}

/** The conversation of a session, in full, as Markdown: copy it, or save it as a file. */
export function CopyAll({ id, children }: { id: string; children?: ReactNode }) {
  const [state, setState] = useState<{ busy: boolean; note: string | null; error: boolean }>({ busy: false, note: null, error: false });
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (note: string, error = false) => {
    setState({ busy: false, note, error });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState({ busy: false, note: null, error: false }), error ? 6000 : 3000);
  };
  const copy = async () => {
    setOpen(false);
    setState({ busy: true, note: null, error: false });
    try {
      const out = await get<Exported>(`/api/sessions/${id}?export=md`);
      await copyText(out.text);
      say(`Copied ${out.messages} message${out.messages === 1 ? "" : "s"}${out.complete ? "" : " (the newest part: Download has more)"}`);
    } catch (err) {
      say((err as Error).message, true);
    }
  };
  return (
    <div className="copy-all">
      {/* Shut it is one chip; a tap lists Copy and Download, and using one shuts it. */}
      {open ? (
        <>
          <button className="chip-btn" disabled={state.busy} onClick={() => void copy()}>Copy all</button>
          {/* Shut after the click has run: removing the link mid-click could drop the download. */}
          <a className="chip-btn" data-track="Download the transcript" href={`/api/sessions/${id}?export=md&download=1&max=64000000`} download onClick={() => setTimeout(() => setOpen(false), 0)}>Download .md</a>
          <button className="chip-btn" aria-label="Hide the list" onClick={() => setOpen(false)}>{"\u00d7"}</button>
        </>
      ) : (
        <button className="chip-btn" aria-expanded={false} disabled={state.busy} onClick={() => setOpen(true)}>{state.busy ? "Copying…" : `Export \u25be`}</button>
      )}
      {children}
      <span className={state.error ? "copy-note error-text" : "copy-note"} role="status" aria-live="polite">{state.note}</span>
    </div>
  );
}
