import { useEffect, useState } from "react";
import { get } from "../api.ts";
import type { ExplorerEntry } from "../explorerLogic.ts";
import { FileIcon, FolderIcon } from "./icons.tsx";

interface Found {
  path: string;
  name: string;
  kind: "dir" | "file";
}

const MIN_CHARS = 2;

/** Files and folders anywhere in the project whose path holds the typed words, under the current folder's own matches. */
export function ExplorerFind({ base, query, here, onDir, onFile }: { base: string; query: string; here: ExplorerEntry[]; onDir: (path: string) => void; onFile: (path: string) => void }) {
  const q = query.trim();
  const [found, setFound] = useState<{ q: string; matches: Found[]; truncated: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (q.length < MIN_CHARS) return;
    let alive = true;
    // A word still being typed does not walk the project on every key.
    const timer = setTimeout(() => {
      setError(null);
      get<{ matches: Found[]; truncated: boolean }>(`${base}/find?q=${encodeURIComponent(q)}`).then(
        (res) => alive && setFound({ q, ...res }),
        (err: Error) => alive && setError(err.message),
      );
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [base, q]);

  if (q.length < MIN_CHARS) return null;
  const listed = new Set(here.map((e) => e.path));
  const matches = found?.q === q ? found.matches.filter((m) => !listed.has(m.path)) : [];
  if (error) return <div className="error" role="alert">{error}</div>;
  if (found?.q !== q) return <div className="sub">Searching the project…</div>;
  if (matches.length === 0) return <div className="sub">Nothing else in the project matches.</div>;
  return (
    <section aria-label="Elsewhere in the project">
      <div className="sub">Elsewhere in the project</div>
      <div className="explorer-list">
        {matches.map((m) => (
          <button key={m.path} className="explorer-row" data-track="Open a found item" title={m.path} onClick={() => (m.kind === "dir" ? onDir(m.path) : onFile(m.path))}>
            <span className={m.kind === "dir" ? "explorer-icon dir" : "explorer-icon"}>{m.kind === "dir" ? <FolderIcon /> : <FileIcon />}</span>
            <span className="explorer-name"><span>{m.path}</span></span>
            <span className="explorer-meta">{m.kind === "dir" ? "folder" : "file"}</span>
          </button>
        ))}
      </div>
      {found.truncated && <div className="sub">Showing the best {found.matches.length}: type more to narrow it.</div>}
    </section>
  );
}
