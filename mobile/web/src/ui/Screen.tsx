import { useEffect, useRef, useState } from "react";
import { parseAnsi, type Span } from "../ansi.ts";
import { highlight } from "../find.ts";
import { bumpFont, clipRules, colsFor, fitFont, screenCols, scrollEnds } from "../logic.ts";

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

/**
 * Terminal text with ANSI colours; follows new output only while the reader is at the bottom.
 * A terminal is wider than a phone, and wrapping its lines tears boxes and rules apart, so by default lines stay whole
 * and the text is sized (8 to 16 px) so the widest fits the phone's width; anything wider scrolls sideways. `wrap` wraps
 * them instead, at 12 to 16 px: a narrow screen still grows to fill the width.
 * `bump` makes the text bigger or smaller than that, so a larger size scrolls sideways.
 * The text stays natively selectable, so a long press selects and copies it.
 * `follow` going up scrolls to the latest line and keeps following, as after running a command.
 * With `find`, the matches are marked and the screen stops following new output; `find.focus` changes each time the
 * current match should be scrolled into view (a step or a new query), not on every refresh.
 */
export interface Find {
  starts: number[];
  length: number;
  current: number;
  focus: number;
}

export function Screen({ text, wrap = false, bump = 0, find, boxRef, follow = 0 }: { text: string; wrap?: boolean; bump?: number; find?: Find; boxRef?: React.RefObject<HTMLPreElement | null>; follow?: number }) {
  const own = useRef<HTMLPreElement>(null);
  const box = boxRef ?? own;
  const pinned = useRef(true);
  const [away, setAway] = useState(false);
  const [down, setDown] = useState(false); // scrolled away from the top
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      setWidth(el.clientWidth - 24); // minus the left and right padding
      // A shorter box (the keyboard opened) leaves the bottom behind unless a reader at the bottom is carried along.
      if (pinned.current) el.scrollTop = el.scrollHeight;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The text is sized so the widest line fills the phone's width. Fit shrinks down to 8 px and scrolls past that; Wrap
  // never goes under 12 px and wraps what does not fit. `bump` is the reader's own text size on top of that.
  const size = bumpFont(fitFont(width, screenCols(text), wrap ? 12 : 8), bump);

  // Wrapped, a rule as wide as the terminal would fill several rows: cut it to one. Not while searching, whose match
  // positions are counted in the whole text.
  const shown = wrap && !find ? clipRules(text, colsFor(width, size)) : text;

  // `follow` goes up when the reader acts on the screen (runs a command): from then on its output is followed even if
  // they had scrolled up to read, and the new text arrives a moment later, so the pin must outlast this render.
  useEffect(() => {
    if (follow) pinned.current = true;
  }, [follow]);
  useEffect(() => {
    const el = box.current;
    if (el && pinned.current && !find) el.scrollTop = el.scrollHeight;
  }, [text, find, follow]);

  useEffect(() => {
    if (find) box.current?.querySelector("mark.current")?.scrollIntoView({ block: "center", inline: "center" });
  }, [find?.focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = () => {
    const el = box.current!;
    const ends = scrollEnds(el.scrollTop, el.scrollHeight, el.clientHeight);
    pinned.current = ends.atBottom;
    setAway(!ends.atBottom);
    setDown(!ends.atTop);
  };
  const top = () => {
    box.current!.scrollTop = 0;
  };
  const jump = () => {
    const el = box.current!;
    el.scrollTop = el.scrollHeight;
  };

  return (
    <div className="screen-wrap">
      <pre ref={box} className={wrap ? "screen" : "screen nowrap"} style={size ? { fontSize: size } : undefined} onScroll={onScroll} tabIndex={0} aria-label="Terminal output" aria-live="off">
        {highlight(parseAnsi(shown), find?.starts ?? [], find?.length ?? 0, find?.current ?? -1).map((p, i) =>
          p.hit ? (
            <mark key={i} className={p.hit === "current" ? "current" : undefined} style={{ ...styleOf(p.style), backgroundColor: undefined, ...(p.hit === "current" ? { color: undefined } : {}) }}>{p.text}</mark>
          ) : (
            <span key={i} style={styleOf(p.style)}>{p.text}</span>
          ),
        )}
      </pre>
      {down && <button className="latest top primary" onClick={top}>Top</button>}
      {away && <button className="latest primary" onClick={jump}>Latest</button>}
    </div>
  );
}
