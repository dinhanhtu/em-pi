import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { get } from "../api.ts";
import { useScrollTarget } from "../hooks.ts";
import { filterWords } from "../logic.ts";
import { CopyButton } from "./CopyButton.tsx";
import { outline, resolveDocLink } from "../markdown.ts";
import { docScrollKey, docScrollTarget, recallDoc, rememberDoc } from "../docMemory.ts";
import { forgetPlace, rememberPlace } from "../scrollMemory.ts";
import { Markdown } from "./Markdown.tsx";
import { PagePreview } from "./PagePreview.tsx";
import { SearchField } from "./SearchField.tsx";
import { pathCandidates } from "./ghostList.ts";
import { DocFind } from "./DocFind.tsx";

const SEARCH_FROM = 8;
const FIND_FROM = 3000; // characters: a shorter file is read at a glance

const isPage = (path: string) => path.endsWith(".html");

/** The project's Markdown files, and the diagram pages archify wrote: pick one to read it as a page. */
export function GitDocs({ base, scroller }: { base: string; scroller?: RefObject<HTMLElement | null> }) {
  const [docs, setDocs] = useState<string[] | null>(null);
  const [open, setOpenRaw] = useState<string | null>(() => recallDoc(base));
  const setOpen = (path: string | null) => (setOpenRaw(path), rememberDoc(base, path));
  const [doc, setDoc] = useState<{ path: string; text: string; truncated: boolean } | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const pending = useRef("");
  const fallbackBox = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const box = scroller ?? fallbackBox;
  const current = doc && doc.path === open ? doc : null;
  const scrollKey = docScrollTarget(base, open, current?.path ?? null, docs !== null);
  const cancelChase = useScrollTarget(box, scrollKey);
  const heads = useMemo(() => (current && open && !isPage(open) ? outline(current.text) : []), [current, open]);
  const jump = (anchor: string) => {
    cancelChase();
    const el = document.getElementById(`md-${anchor}`);
    // a heading inside a folded callout is hidden, so open every callout above it before scrolling
    for (let d = el?.closest("details.md-callout"); d; d = d.parentElement?.closest("details.md-callout") ?? null) (d as HTMLDetailsElement).open = true;
    el?.scrollIntoView({ block: "start" });
    if (scrollKey && box.current) rememberPlace(scrollKey, box.current.scrollTop);
  };
  // A link into another file waits for that file to arrive before scrolling.
  useEffect(() => {
    if (!current || !pending.current) return;
    const anchor = pending.current;
    pending.current = "";
    const timer = setTimeout(() => jump(anchor), 0);
    return () => clearTimeout(timer);
  }, [current]);

  useEffect(() => {
    let alive = true;
    get<{ docs: string[] }>(`${base}/docs`).then((r) => alive && setDocs(r.docs), (e: Error) => alive && setError(e.message));
    return () => { alive = false; };
  }, [base]);
  useEffect(() => {
    setDoc(null);
    if (!open) return;
    let alive = true;
    get<{ text: string; truncated: boolean }>(`${base}/doc?path=${encodeURIComponent(open)}`)
      .then((r) => alive && setDoc({ path: open, ...r }), (e: Error) => alive && setError(e.message));
    return () => { alive = false; };
  }, [base, open]);

  if (open) {
    return (
      <section className="git-section" aria-label={open}>
        <div className="git-section-head">
          <button data-track="Back to the docs list" onClick={() => (setOpen(null), setError(null))}>‹ Files</button>
          <h2 className="doc-path">{open}</h2>
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {!current && !error && <div className="notice">Loading…</div>}
        {current && isPage(open) && <PagePreview html={current.text} title={open} />}
        {current && !isPage(open) && (
          <div className="msg assistant md-file">
            {current.text.length >= FIND_FROM && <DocFind key={current.path} body={body} text={current.text} />}
            {heads.length >= 4 && (
              <details className="md-toc">
                <summary>Contents</summary>
                {heads.map((h) => <button key={h.slug} data-track="Jump to a heading" style={{ paddingLeft: (h.level - 1) * 14 }} onClick={() => jump(h.slug)}>{h.text}</button>)}
              </details>
            )}
            <div ref={body}><Markdown text={current.text} files={{
              resolve: (h) => resolveDocLink(open, h, docs ?? []),
              open: (p, a) => {
                if (p === open) return jump(a);
                if (a) {
                  pending.current = a;
                  forgetPlace(docScrollKey(base, p));
                }
                setOpen(p);
              },
              jump,
            }} /></div>
            {current.truncated && <div className="sub">Cut at 200 KB.</div>}
            <div className="msg-foot"><span /><CopyButton text={() => current.text} onError={(m) => window.alert(m)} /></div>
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
          <SearchField
            value={query}
            onValue={setQuery}
            count={shown.length}
            names={() => pathCandidates(docs ?? [])}
            storeKey="search-recent:git-docs"
            placeholder="Filter files"
            aria-label="Filter files"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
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
