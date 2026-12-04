import type { Span } from "../ansi.ts";
import type { LoupeView } from "../useLoupe.ts";

/** Same colouring as the screen: reverse video swaps the two colours. */
function styleOf(s: Span["style"]): React.CSSProperties {
  const fg = s.reverse ? (s.bg ?? "var(--screen-bg)") : s.fg;
  const bg = s.reverse ? (s.fg ?? "var(--screen-fg)") : s.bg;
  return { color: fg, backgroundColor: bg, fontWeight: s.bold ? 700 : undefined, opacity: s.dim ? 0.65 : undefined, textDecoration: s.underline ? "underline" : undefined };
}

/** A strip of magnified lines above the finger, with the character under it in the middle (a band marks its line). */
export function Loupe({ view }: { view: LoupeView }) {
  const below = view.y < 190; // near the top there is no room above the finger
  const top = below ? view.y + 36 : view.y - 150;
  return (
    <div className="loupe" style={{ top }} aria-hidden="true">
      <div className="loupe-band" style={{ top: `calc(6px + ${view.focus * 1.5}em)` }} />
      {view.rows.map((row, r) => (
        <div className="loupe-row" key={r}>
          <span className="loupe-line" style={{ marginLeft: `calc(50% - ${view.col + 0.5}ch)` }}>
            {row.length ? row.map((p, i) => <span key={i} style={styleOf(p.style)}>{p.text}</span>) : " "}
          </span>
        </div>
      ))}
      <div className="loupe-caret" />
    </div>
  );
}
