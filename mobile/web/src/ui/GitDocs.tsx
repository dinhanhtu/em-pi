import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../api.ts";
import { filterWords } from "../logic.ts";
import { CopyButton } from "./CopyButton.tsx";
import { outline, resolveDocLink } from "../markdown.ts";
import { recallDoc, rememberDoc } from "../docMemory.ts";
import { Markdown } from "./Markdown.tsx";
import { PagePreview } from "./PagePreview.tsx";

const SEARCH_FROM = 8;

const isPage = (path: string) => path.endsWith(".html");

/** The project's Markdown files, and the diagram pages archify wrote: pick one to read it as a page. */
export function GitDocs({ base }: { base: string }) {
  const [docs, setDocs] = useState<string[] | null>(null);
  const [open, setOpenRaw] = useState<string | null>(() => recallDoc(base));
  const setOpen = (path: string | null) => (setOpenRaw(path), rememberDoc(base, path));
  const [doc, setDoc] = useState<{ text: string; truncated: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pending = useRef("");
  const heads = useMemo(() => (doc && open && !isPage(open) ? outline(doc.text) : []), [doc, open]);
  const jump = (anchor: string) => document.getElementById(`md-${anchor}`)?.scrollIntoView({ block: "start" });
  // A link into another file waits for that file to arrive before scrolling.
  useEffect(() => {
    if (doc && pending.current) setTimeout(() => (jump(pending.current), (pending.current = "")), 0);
  }, [doc]);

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
          <button data-track="Back to the docs list" onClick={() => (setOpen(null), setError(null))}>‹ Files</button>
          <h2 className="doc-path">{open}</h2>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {!doc && !error && <div className="notice">Loading…</div>}
        {doc && isPage(open) && <PagePreview html={doc.text} title={open} />}
        {doc && !isPage(open) && (
          <div className="msg assistant md-file">
            {heads.length >= 4 && (
              <details className="md-toc">
                <summary>Contents</summary>
                {heads.map((h) => <button key={h.slug} data-track="Jump to a heading" style={{ paddingLeft: (h.level - 1) * 14 }} onClick={() => jump(h.slug)}>{h.text}</button>)}
              </details>
            )}
            <Markdown text={doc.text} files={{ resolve: (h) => resolveDocLink(open, h, docs ?? []), open: (p, a) => (a && p !== open ? (pending.current = a, setOpen(p)) : p === open ? jump(a) : setOpen(p)), jump }} />
            {doc.truncated && <div className="sub">Cut at 200 KB.</div>}
            <div className="msg-foot"><span /><CopyButton text={() => doc.text} onError={(m) => window.alert(m)} /></div>
          </div>
        )}
      </section>
    );
  }
  const shown = filterWords(docs ?? [], query, (p) => p);
  const filtering = query.trim() !== "";
  return (
    <section className="git-section" aria-label="Documents">
      {error && <div className="error" role="alert">{error}</div>}
      {docs && docs.length === 0 && <div className="notice">No Markdown files or diagram pages in this project.</div>}
      {!docs && !error && <div className="notice">Looking for documents…</div>}
      {((docs && docs.length > SEARCH_FROM) || query !== "") && (
        <div className="find-bar">
          <input
            type="search"
            value={query}
            placeholder="Filter files"
            aria-label="Filter files"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          />
          {filtering && docs && <span className="find-count" aria-live="polite">{shown.length}/{docs.length}</span>}
        </div>
      )}
      {docs && docs.length > 0 && shown.length === 0 && <div className="notice">No file matches.</div>}
      {shown.map((p) => {
        const slash = p.lastIndexOf("/");
        return (
          <div key={p} className="git-file">
            <button className="doc-row" data-track="Open a doc" onClick={() => setOpen(p)}>
              <span className="sub">{slash >= 0 ? p.slice(0, slash + 1) : ""}</span>{p.slice(slash + 1)}
            </button>
          </div>
        );
      })}
    </section>
  );
}
