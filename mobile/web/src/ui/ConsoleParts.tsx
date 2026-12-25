import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { post } from "../api.ts";
import { parseAnsi, type Style } from "../ansi.ts";
import { findAll, keepLines, markPieces } from "../consoleLogic.ts";
import { copyText } from "../clipboard.ts";
import { scrollEnds } from "../logic.ts";

export interface Run { id: string; command: string; started: number; ended: number | null; exit: number | null; output: string; label: string; pinned: boolean; shortened: boolean; share?: { token: string; expires: number } | null }

const ansiStyle = (s: Style): CSSProperties => ({
  color: s.reverse ? s.bg : s.fg,
  backgroundColor: s.reverse ? s.fg : s.bg,
  fontWeight: s.bold ? 700 : undefined,
  opacity: s.dim ? 0.6 : undefined,
  textDecoration: s.underline ? "underline" : undefined,
});

/** Command output kept with its ANSI codes: rendered as coloured spans, never raw HTML. */
export const plainOf = (text: string): string => parseAnsi(text).map((sp) => sp.text).join("");

/** `query` matches are marked; `cur` is the one (of this output's) being looked at, or -1. `only` keeps just the lines that match. */
const Ansi = memo(({ text, query, cur, only }: { text: string; query: string; cur: number; only: boolean }) => {
  const spans = useMemo(() => (only && query ? keepLines(parseAnsi(text), query) : parseAnsi(text)), [text, query, only]);
  if (only && query && spans.length === 0) return <span className="no-lines">No line matches.</span>;
  const starts = useMemo(() => findAll(spans.map((sp) => sp.text).join(""), query), [spans, query]);
  if (starts.length === 0) return <>{spans.map((sp, i) => <span key={i} style={ansiStyle(sp.style)}>{sp.text}</span>)}</>;
  let pos = 0;
  let k = 0;
  return <>{spans.map((sp, i) => {
    while (k < starts.length && starts[k]! + query.length <= pos) k++;
    const pieces = markPieces(sp.text, pos, starts, query.length, k);
    pos += sp.text.length;
    return <span key={i} style={ansiStyle(sp.style)}>{pieces.map((p, j) => p.hit < 0 ? p.text : <mark key={j} className={p.hit === cur ? "cur" : undefined}>{p.text}</mark>)}</span>;
  })}</>;
});

/** The strip under a run's header for its public link: the warning before one is made, then the link with Copy, Send and Revoke. */
export function ShareBar({ share, asking, onCreate, onCancel, onRevoke }: { share: { token: string; expires: number } | null; asking: boolean; onCreate: () => void; onCancel: () => void; onRevoke: () => void }) {
  const [copied, setCopied] = useState(false);
  if (share) {
    const url = `${location.origin}/s/${share.token}`;
    const mins = Math.max(1, Math.ceil((share.expires - Date.now()) / 60_000));
    return (
      <div className="share-bar">
        <input readOnly aria-label="Link to this output" value={url} onFocus={(e) => e.currentTarget.select()} />
        <small>Anyone with this link can read the output for {mins} more min.</small>
        <button onClick={() => void copyText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); })}>{copied ? "Copied" : "Copy link"}</button>
        {typeof navigator.share === "function" && <button onClick={() => void navigator.share({ url }).catch(() => undefined)}>Send{"\u2026"}</button>}
        <button onClick={onRevoke}>Revoke</button>
      </div>
    );
  }
  if (!asking) return null;
  return (
    <div className="share-bar">
      <small>Anyone with the link can read this output for 1 hour, without signing in. Check it for passwords and keys first.</small>
      <button onClick={onCreate}>Create link</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  );
}

/** The strip for naming a run: a field with the current label, Save (an empty field takes the name away) and Cancel. */
export function LabelBar({ initial, onSave, onCancel }: { initial: string; onSave: (label: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(initial);
  return (
    <form className="label-bar" onSubmit={(e) => { e.preventDefault(); onSave(text.trim()); }}>
      <input aria-label="Name for this run" placeholder="Name this run" value={text} maxLength={80} autoFocus onChange={(e) => setText(e.target.value)} />
      <button type="submit">Save</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}

/**
 * A run's output box. A running command's box follows its end while it is scrolled to the end; scrolled up, it holds still so older output can be read.
 * `sent` goes up when an answer is sent to the command: its reply prints at the end, so the box follows again.
 */
export function RunOutput({ text, running, onLift, query, cur, only, sent }: { text: string; running: boolean; onLift: (pre: HTMLPreElement) => void; query: string; cur: number; only: boolean; sent: number }) {
  const box = useRef<HTMLPreElement>(null);
  const follow = useRef(true);
  const scrolled = useRef(false); // a finished run that was never scrolled shows its start, so only a box the reader moved is carried along
  // The keyboard opening shortens the box (its height is a share of the screen); one at its end stays at its end.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (follow.current && (running || scrolled.current)) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, [running]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || sent === 0) return;
    follow.current = true;
    el.scrollTop = el.scrollHeight;
  }, [sent]);
  useLayoutEffect(() => {
    const el = box.current;
    if (el && running && follow.current) el.scrollTop = el.scrollHeight;
  }, [text, running]);
  return (
    <pre ref={box} onScroll={(e) => { const t = e.currentTarget; scrolled.current = true; follow.current = scrollEnds(t.scrollTop, t.scrollHeight, t.clientHeight).atBottom; }} onMouseUp={(e) => onLift(e.currentTarget)} onTouchEnd={(e) => onLift(e.currentTarget)}><Ansi text={text} query={query} cur={cur} only={only} /></pre>
  );
}

/** An answer to the command that is running: a prompt such as y/n waits on it, and Ctrl-D ends a command that reads until the end. */
export function RunInput({ url, onError, onSent }: { url: string; onError: (m: string) => void; onSent: () => void }) {
  const [line, setLine] = useState("");
  const send = (body: { line: string } | { eof: true }) => {
    onSent();
    return post(url, body).then(() => undefined, (e: Error) => onError(e.message));
  };
  return (
    <form className="run-input" onSubmit={(e) => { e.preventDefault(); void send({ line }).then(() => setLine("")); }}>
      <input type="text" aria-label="Answer the running command" placeholder="Answer…" value={line} onChange={(e) => setLine(e.target.value)} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} />
      <button type="button" onClick={() => void send({ line: "y" })}>y</button>
      <button type="button" onClick={() => void send({ line: "n" })}>n</button>
      <button type="submit">Send</button>
      <button type="button" aria-label="End the input (Ctrl-D)" onClick={() => void send({ eof: true })}>^D</button>
    </form>
  );
}
