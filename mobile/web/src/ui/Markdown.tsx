import type { ReactNode } from "react";

// Small subset on purpose: fenced code, `inline code` and **bold**. Built as React
// nodes, never as HTML, so agent output cannot inject markup.
const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/g;

function inline(text: string, key: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={`${key}${i}`}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={`${key}${i}`}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

export function Markdown({ text }: { text: string }) {
  // Odd-numbered segments of a split on ``` are code blocks (an unclosed fence counts as code).
  return (
    <>
      {text.split("```").map((seg, i) =>
        i % 2 === 1 ? (
          <pre className="code" key={i}>{seg.replace(/^[^\n]*\n/, "")}</pre>
        ) : (
          <span key={i}>{inline(seg, String(i))}</span>
        ),
      )}
    </>
  );
}
