import { useEffect, useState } from "react";
import { get, post } from "../api.ts";
import { svgSrc, type Diagram as Kind } from "../diagrams.ts";
import { MathBlock } from "./Math.tsx";
import { Mermaid } from "./Mermaid.tsx";

// Graphviz is a wasm build of a megabyte or more: loaded when the first dot fence shows up, like Mermaid.
let viz: Promise<{ renderString(src: string, opts: { format: "svg" }): string }> | null = null;
const loadViz = () => (viz ??= import("@viz-js/viz").then((m) => m.instance()));

let engines: Promise<string[]> | null = null;
/** The engines the server has a Kroki for; asked once, and again after a failed ask (offline). */
const krokiEngines = (): Promise<string[]> => (engines ??= get<{ engines: string[] }>("/api/diagram/engines").then((r) => r.engines, () => ((engines = null), [])));

const drawn = new Map<string, string>();
const MAX_CACHED = 40;
async function kroki(engine: string, code: string): Promise<string> {
  const key = `${engine}\0${code}`;
  const hit = drawn.get(key);
  if (hit) return hit;
  if (!(await krokiEngines()).includes(engine)) throw new Error("no diagram server");
  const { svg } = await post<{ svg: string }>("/api/diagram", { engine, code });
  if (drawn.size >= MAX_CACHED) drawn.delete(drawn.keys().next().value!);
  drawn.set(key, svg);
  return svg;
}

/** A diagram drawn off the main path: the code shows while it draws and stays when it cannot (a syntax error, no Kroki, offline). */
function Drawn({ code, draw }: { code: string; draw: () => Promise<string> }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setSvg(null);
    draw().then((s) => alive && setSvg(s), () => {});
    return () => { alive = false; };
    // `draw` is a new closure every render; the code is what decides whether the picture changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  if (svg === null) return <pre className="code">{code}</pre>;
  return <div className="diagram"><img className="picture" alt="Diagram" src={svgSrc(svg)} /></div>;
}

/** A closed diagram fence drawn as a picture. */
export function Diagram({ kind, code }: { kind: Kind; code: string }) {
  if (kind.kind === "mermaid") return <Mermaid code={code} />;
  if (kind.kind === "math") return <MathBlock tex={code} />;
  if (kind.kind === "dot") return <Drawn code={code} draw={() => loadViz().then((v) => v.renderString(code, { format: "svg" }))} />;
  return <Drawn code={code} draw={() => kroki(kind.engine, code)} />;
}
