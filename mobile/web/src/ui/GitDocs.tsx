import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { CopyButton } from "./CopyButton.tsx";
import { resolveDocLink } from "../markdown.ts";
import { Markdown } from "./Markdown.tsx";

/** The project's Markdown files: pick one to read it as a page. */
export function GitDocs({ base }: { base: string }) {
  const [docs, setDocs] = useState<string[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [doc, setDoc] = useState<{ text: string; truncated: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    get<{ docs: string[] }>(`${base}/docs`).then((r) => setDocs(r.docs), (e: Error) => setError(e.message));
  }, [base]);
  useEffect(() => {
    setDoc(null);
    if (open) get<{ text: string; truncated: boolean }>(`${base}/doc?path=${encodeURIComponent(open)}`).then(setDoc, (e: Error) => setError(e.message));
  }, [base, open]);

  if (open) {
    return (
      <section className="git-section" aria-label={open}>
        <div className="git-section-head">
          <button onClick={() => (setOpen(null), setError(null))}>‹ Files</button>
          <h2 className="doc-path">{open}</h2>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {!doc && !error && <div className="notice">Loading…</div>}
        {doc && (
          <div className="msg assistant md-file">
            <Markdown text={doc.text} files={{ resolve: (h) => resolveDocLink(open, h, docs ?? []), open: setOpen }} />
            {doc.truncated && <div className="sub">Cut at 200 KB.</div>}
            <div className="msg-foot"><span /><CopyButton text={() => doc.text} onError={(m) => window.alert(m)} /></div>
          </div>
        )}
      </section>
    );
  }
  const shown = (docs ?? []).filter((p) => p.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <section className="git-section" aria-label="Markdown files">
      {error && <div className="error" role="alert">{error}</div>}
      {docs && docs.length === 0 && <div className="notice">No Markdown files in this project.</div>}
      {!docs && !error && <div className="notice">Looking for Markdown files…</div>}
      {docs && docs.length > 8 && <input aria-label="Filter files" placeholder="Filter" value={query} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setQuery(e.target.value)} />}
      {shown.map((p) => {
        const slash = p.lastIndexOf("/");
        return (
          <div key={p} className="git-file">
            <button className="doc-row" onClick={() => setOpen(p)}>
              <span className="sub">{slash >= 0 ? p.slice(0, slash + 1) : ""}</span>{p.slice(slash + 1)}
            </button>
          </div>
        );
      })}
    </section>
  );
}
