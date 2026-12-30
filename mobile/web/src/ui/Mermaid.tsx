import { useEffect, useState } from "react";
import type { Mermaid as MermaidLib } from "mermaid";

// Mermaid is a megabyte and most messages hold no diagram, so it loads on the first fence that needs it.
let loading: Promise<MermaidLib> | null = null;
const mermaid = () => (loading ??= import("mermaid").then((m) => m.default));

const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
};

let seq = 0;

// Mermaid sizes the svg to its box, which shrinks a wide diagram's text past reading on a phone: pin the
// natural size from the viewBox instead and let the box scroll.
const naturalSize = (svg: string): string => {
  const vb = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!vb) return svg;
  return svg.replace(/<svg\b[^>]*>/, (tag) => tag.replace(/\s(?:width|height|style)="[^"]*"/g, "").replace("<svg", `<svg width="${vb[1]}" height="${vb[2]}"`));
};

/** A closed mermaid fence drawn as a picture. The code shows while it renders and stays when it cannot parse. */
export function Mermaid({ code }: { code: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  const [dark, setDark] = useState(isDark);
  useEffect(() => {
    // the theme or palette button can flip the effective darkness without remounting the picture
    const mo = new MutationObserver(() => setDark(isDark()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-palette"] });
    return () => mo.disconnect();
  }, []);
  useEffect(() => {
    let alive = true;
    setSvg(null);
    mermaid()
      .then((m) => (m.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default", fontFamily: "system-ui, sans-serif" }), m.render(`mm-${++seq}`, code)))
      .then((r) => { if (alive) setSvg(naturalSize(r.svg)); })
      .catch(() => {}); // a half-written or unreadable diagram simply stays code
    return () => { alive = false; };
  }, [code, dark]);
  if (svg === null) return <pre className="code">{code}</pre>;
  return <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} />;
}
