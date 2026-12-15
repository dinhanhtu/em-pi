// Which code fences the app draws as pictures, and how. Mermaid, Graphviz and math render on the phone; plantuml, d2 and dbml
// go through the server's Kroki (diagram-routes.ts), which only draws them when its owner configured one.

export type Diagram = { kind: "mermaid" } | { kind: "dot" } | { kind: "kroki"; engine: "plantuml" | "d2" | "dbml" } | { kind: "math" };

const BY_LANG: Record<string, Diagram> = {
  mermaid: { kind: "mermaid" },
  mmd: { kind: "mermaid" },
  dot: { kind: "dot" },
  graphviz: { kind: "dot" },
  gv: { kind: "dot" },
  plantuml: { kind: "kroki", engine: "plantuml" },
  puml: { kind: "kroki", engine: "plantuml" },
  d2: { kind: "kroki", engine: "d2" },
  dbml: { kind: "kroki", engine: "dbml" },
  math: { kind: "math" },
  latex: { kind: "math" },
  tex: { kind: "math" },
};

/** The way to draw a fence's language, or null when it is plain code. */
export const diagramOf = (lang: string): Diagram | null => (Object.hasOwn(BY_LANG, lang) ? BY_LANG[lang]! : null);

/** An svg as an <img> source: shown as a picture, so nothing inside it (a link, a script a diagram engine let through) can run. */
export function svgSrc(svg: string): string {
  let bin = ""; // a spread into fromCharCode overflows the stack on a large drawing
  for (const b of new TextEncoder().encode(svg)) bin += String.fromCharCode(b);
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}
