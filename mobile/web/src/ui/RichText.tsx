import { useState } from "react";
import { Markdown } from "./Markdown.tsx";
import { fullText } from "./fullText.ts";
import "./richText.css";

/** Text an agent or a routine wrote, as markdown (never as HTML: `Markdown` builds nodes, so what it printed cannot add markup). */
export function RichText({ text }: { text: string }) {
  return <div className="rich"><Markdown text={text} /></div>;
}

/** The same text, with a way back to exactly what was printed: a log or JSON can read badly as markdown. */
export function OutputText({ text }: { text: string }) {
  const [raw, setRaw] = useState(false);
  return (
    <>
      {raw ? <pre className="prompt" style={{ ...fullText, fontFamily: "ui-monospace, monospace", fontSize: 12 }}>{text}</pre> : <RichText text={text} />}
      <button aria-pressed={raw} onClick={() => setRaw(!raw)} style={{ minHeight: 44 }}>{raw ? "Show formatted" : "Show raw"}</button>
    </>
  );
}
