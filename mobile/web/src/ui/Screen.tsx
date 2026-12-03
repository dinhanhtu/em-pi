import { useEffect, useRef, useState } from "react";
import { parseAnsi, type Span } from "../ansi.ts";

const styleOf = (s: Span["style"]): React.CSSProperties => {
  const fg = s.reverse ? (s.bg ?? "var(--screen-bg)") : s.fg;
  const bg = s.reverse ? (s.fg ?? "var(--screen-fg)") : s.bg;
  return {
    color: fg,
    backgroundColor: bg,
    fontWeight: s.bold ? 700 : undefined,
    opacity: s.dim ? 0.65 : undefined,
    textDecoration: s.underline ? "underline" : undefined,
  };
};

/** Terminal text with ANSI colours; follows new output only while the reader is at the bottom. */
export function Screen({ text }: { text: string }) {
  const box = useRef<HTMLPreElement>(null);
  const pinned = useRef(true);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [text]);

  const onScroll = () => {
    const el = box.current!;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    setAway(!pinned.current);
  };
  const jump = () => {
    const el = box.current!;
    el.scrollTop = el.scrollHeight;
  };

  return (
    <div className="screen-wrap">
      <pre ref={box} className="screen" onScroll={onScroll} tabIndex={0} aria-label="Terminal output" aria-live="off">
        {parseAnsi(text).map((s, i) => (
          <span key={i} style={styleOf(s.style)}>{s.text}</span>
        ))}
      </pre>
      {away && <button className="latest primary" onClick={jump}>Latest</button>}
    </div>
  );
}
