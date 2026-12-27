import type { ReactNode } from "react";
import { type Align, type Block, SINGLE_MATH, anchorOf, imageOf, outline, parseBlocks, singleMath, splitCallouts, splitUrls, tintOf } from "../markdown.ts";
import { fenceLang } from "../logic.ts";
import { diagramOf } from "../diagrams.ts";
import { CodeBlock } from "./CodeBlock.tsx";
import { Diagram } from "./Diagram.tsx";
import { MathBlock, MathInline } from "./Math.tsx";
import { PathCode } from "./PathCode.tsx";
import { ReplyImage } from "./ReplyImage.tsx";
import { chatPane, pathOfCode, splitPaths } from "../pathLogic.ts";

// A small subset on purpose: fenced code, math, headings, lists, quotes, tables, links, `code`, **bold** and *italic*.
// Built as React nodes, never as HTML, so agent output cannot inject markup.
const INLINE = new RegExp(`(\`[^\`\\n]+\`|\\$\\$(?:(?!\\$\\$)[^\\n])+\\$\\$|${SINGLE_MATH.source}|\\*\\*[^*\\n]+\\*\\*|<img\\s[^>]*>|!\\[[^\\]\\n]*\\]\\([^)\\s]+\\)|\\[[^\\]\\n]+\\]\\([^)\\s]+\\)|\\*[^*\\s][^*\\n]*\\*)`, "g");
const LINK = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/;
const FILE_LINK = /^\[([^\]]+)\]\(([^)\s]+)\)$/;

/** Lets a viewed file's relative links open other project files; without it such links stay as typed. */
export type FileLinks = { resolve: (href: string) => string | null; open: (path: string, anchor: string) => void; jump: (anchor: string) => void };

const cssColor = (c?: string) => c === undefined || CSS.supports("color", c);

/** A coloured word or phrase; null when it is real math or a colour the browser does not know (KaTeX then draws it). */
function tinted(tex: string, key: string): ReactNode | null {
  const t = tintOf(tex);
  if (!t || ![t.color, t.bg, t.border].every(cssColor)) return null;
  const box = t.bg || t.border ? { padding: "0 4px", borderRadius: 4 } : undefined;
  return <span key={key} style={{ color: t.color, background: t.bg, border: t.border && `1px solid ${t.border}`, ...box }}>{t.text}</span>;
}

function inline(text: string, key: string, files?: FileLinks): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    const k = `${key}${i}`;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const code = part.slice(1, -1);
      const pane = chatPane(location.hash);
      const path = pane ? pathOfCode(code) : null;
      if (pane && path) return <PathCode key={k} pane={pane} code={code} path={path} />;
      return <code key={k}>{code}</code>;
    }
    if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
      const tex = part.slice(2, -2).trim();
      if (tex) return <MathInline key={k} tex={tex} />;
    }
    const tex1 = singleMath(part);
    if (tex1 !== null) return tinted(tex1, k) ?? <MathInline key={k} tex={tex1.trim()} delim="$" />;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={k}>{inline(part.slice(2, -2), k, files)}</strong>;
    const image = imageOf(part);
    if (image) return <ReplyImage key={k} pane={chatPane(location.hash)} src={image.src} alt={image.alt} />;
    const link = LINK.exec(part);
    if (link) return <a key={k} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    const rel = files && FILE_LINK.exec(part);
    if (rel) {
      const href = rel[2]!;
      const path = href.startsWith("#") ? "" : files.resolve(href);
      if (!path && !href.startsWith("#")) return rel[1];
      const go = () => (path ? files.open(path, anchorOf(href)) : files.jump(anchorOf(href)));
      return <a key={k} href="#" className="md-doc" onClick={(e) => (e.preventDefault(), go())}>{rel[1]}</a>;
    }
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*") && !part.startsWith("**")) return <em key={k}>{inline(part.slice(1, -1), k, files)}</em>;
    const pane = chatPane(location.hash);
    return splitUrls(part).map((u, n) => {
      if (u.url) return <a key={`${k}u${n}`} href={u.url} target="_blank" rel="noopener noreferrer">{u.text}</a>;
      return pane ? splitPaths(u.text).map((t, j) => (t.path ? <PathCode key={`${k}u${n}p${j}`} pane={pane} code={t.text} path={t.path} /> : t.text)) : u.text;
    });
  });
}

const style = (a: Align) => (a ? { textAlign: a } : undefined);

function block(b: Block, key: string, files?: FileLinks, id?: string): ReactNode {
  switch (b.kind) {
    case "heading": return <div key={key} id={id && `md-${id}`} className={`md-h md-h${Math.min(b.level, 3)}`}>{inline(b.text, key, files)}</div>;
    case "rule": return <hr key={key} className="md-rule" />;
    case "math": return <MathBlock key={key} tex={b.text} />;
    case "quote": return <blockquote key={key} className="md-quote">{inline(b.text, key, files)}</blockquote>;
    case "para": return <p key={key} className="md-p">{inline(b.text, key, files)}</p>;
    case "list": return (
      <ul key={key} className="md-list">
        {b.items.map((it, i) => <li key={i} style={{ marginLeft: it.depth * 16 }}><span className="md-mark">{it.marker}</span><span>{inline(it.text, `${key}.${i}`, files)}</span></li>)}
      </ul>
    );
    case "table": return (
      <div key={key} className="md-table">
        <table>
          <thead><tr>{b.head.map((c, i) => <th key={i} style={style(b.align[i] ?? null)}>{inline(c, `${key}h${i}`, files)}</th>)}</tr></thead>
          <tbody>{b.rows.map((r, ri) => <tr key={ri}>{b.head.map((_, i) => <td key={i} style={style(b.align[i] ?? null)}>{inline(r[i] ?? "", `${key}.${ri}.${i}`, files)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
}

/** Callouts first (a callout may hold fences), then what lies between them split on ``` into prose and code. `heads` is consumed in document order. */
function render(text: string, key: string, files: FileLinks | undefined, heads: { slug: string }[]): ReactNode[] {
  return splitCallouts(text).flatMap((piece, p): ReactNode[] => {
    const k = `${key}${p}`;
    if (piece.kind === "callout") {
      return [(
        // `open` is only the starting state: React leaves the attribute alone afterwards, so a fold survives the streaming re-renders
        <details key={k} className={`md-callout md-${piece.name}`} open>
          <summary className="md-callout-title"><span>{inline(piece.title, `${k}t`, files)}</span></summary>
          {render(piece.body, `${k}.`, files, heads)}
        </details>
      )];
    }
    // Odd-numbered segments of a split on ``` are code blocks (an unclosed fence counts as code).
    const segs = piece.text.split("```");
    return segs.flatMap((seg, i): ReactNode[] => {
      if (i % 2 !== 1) return parseBlocks(seg).map((b, j) => block(b, `${k}-${i}-${j}`, files, b.kind === "heading" ? heads.shift()?.slug : undefined));
      // an open fence (the last segment, still streaming) stays code until its closing ``` lands
      const { lang, code } = fenceLang(seg);
      const diagram = diagramOf(lang);
      if (diagram && i < segs.length - 1) return [<Diagram key={`${k}-${i}`} kind={diagram} code={code} />];
      return [<CodeBlock key={`${k}-${i}`} code={code} done={i < segs.length - 1} />];
    });
  });
}

export function Markdown({ text, files }: { text: string; files?: FileLinks }) {
  // Headings get anchors only in a file view: replies share one page, so their ids would repeat.
  return <>{render(text, "", files, files ? outline(text) : [])}</>;
}
