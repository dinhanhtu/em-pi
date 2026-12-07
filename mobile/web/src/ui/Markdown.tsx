import type { ReactNode } from "react";
import { type Align, type Block, parseBlocks } from "../markdown.ts";

// A small subset on purpose: fenced code, headings, lists, quotes, tables, links, `code`, **bold** and *italic*.
// Built as React nodes, never as HTML, so agent output cannot inject markup.
const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|\*[^*\s][^*\n]*\*)/g;
const LINK = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/;

function inline(text: string, key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}${i}`;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={k}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={k}>{inline(part.slice(2, -2), k)}</strong>;
    const link = LINK.exec(part);
    if (link) return <a key={k} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*") && !part.startsWith("**")) return <em key={k}>{inline(part.slice(1, -1), k)}</em>;
    return part;
  });
}

const style = (a: Align) => (a ? { textAlign: a } : undefined);

function block(b: Block, key: string): ReactNode {
  switch (b.kind) {
    case "heading": return <div key={key} className={`md-h md-h${Math.min(b.level, 3)}`}>{inline(b.text, key)}</div>;
    case "rule": return <hr key={key} className="md-rule" />;
    case "quote": return <blockquote key={key} className="md-quote">{inline(b.text, key)}</blockquote>;
    case "para": return <p key={key} className="md-p">{inline(b.text, key)}</p>;
    case "list": return (
      <ul key={key} className="md-list">
        {b.items.map((it, i) => <li key={i} style={{ marginLeft: it.depth * 16 }}><span className="md-mark">{it.marker}</span><span>{inline(it.text, `${key}.${i}`)}</span></li>)}
      </ul>
    );
    case "table": return (
      <div key={key} className="md-table">
        <table>
          <thead><tr>{b.head.map((c, i) => <th key={i} style={style(b.align[i] ?? null)}>{inline(c, `${key}h${i}`)}</th>)}</tr></thead>
          <tbody>{b.rows.map((r, ri) => <tr key={ri}>{b.head.map((_, i) => <td key={i} style={style(b.align[i] ?? null)}>{inline(r[i] ?? "", `${key}.${ri}.${i}`)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
}

export function Markdown({ text }: { text: string }) {
  // Odd-numbered segments of a split on ``` are code blocks (an unclosed fence counts as code).
  return (
    <>
      {text.split("```").map((seg, i) =>
        i % 2 === 1 ? (
          <pre className="code" key={i}>{seg.replace(/^[^\n]*\n/, "")}</pre>
        ) : (
          parseBlocks(seg).map((b, j) => block(b, `${i}-${j}`))
        ),
      )}
    </>
  );
}
