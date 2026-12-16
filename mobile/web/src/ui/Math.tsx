import { useEffect, useRef, useState, type RefObject } from "react";

// KaTeX and its fonts are only needed when a message or doc holds math, so they load on demand (installed via mermaid).
let loading: Promise<typeof import("katex").default> | null = null;
const loadKatex = () =>
  (loading ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(
    ([m]) => m.default,
    (err) => {
      loading = null;
      throw err;
    },
  ));

function useMath(ref: RefObject<HTMLElement | null>, tex: string, displayMode: boolean): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    setOk(false);
    loadKatex()
      .then((katex) => {
        const el = ref.current;
        if (!alive || !el) return;
        // trust: false blocks links and HTML commands; katex.render builds DOM nodes directly without innerHTML.
        katex.render(tex, el, { displayMode, throwOnError: true, trust: false, strict: "ignore", maxExpand: 1000 });
        setOk(true);
      })
      .catch(() => {
        if (!alive) return;
        if (ref.current) ref.current.textContent = "";
        setOk(false);
      });
    return () => {
      alive = false;
    };
  }, [ref, tex, displayMode]);
  return ok;
}

/** A display math block (`$$ ... $$` or a math fence): stays code while KaTeX loads or when it cannot parse. */
export function MathBlock({ tex }: { tex: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const ok = useMath(ref, tex, true);
  return (
    <>
      {!ok && <pre className="code">{tex}</pre>}
      <div ref={ref} className="math-block" hidden={!ok} />
    </>
  );
}

/** An inline `$$ ... $$` expression inside prose: keeps the typed text while loading or on a parse error. */
export function MathInline({ tex, delim = "$$" }: { tex: string; delim?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const ok = useMath(ref, tex, false);
  return (
    <>
      {!ok && `${delim}${tex}${delim}`}
      <span ref={ref} className="math-inline" hidden={!ok} />
    </>
  );
}
