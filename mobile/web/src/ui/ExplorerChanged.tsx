import { useState } from "react";
import { changedRows } from "../explorerLogic.ts";
import { FileIcon, FolderIcon } from "./icons.tsx";

/** One chip that lists every file git reports as changed in the project, wherever it is, so what an agent touched is one tap away. */
export function ExplorerChanged({ paths, onDir, onFile }: { paths: string[]; onDir: (path: string) => void; onFile: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  if (paths.length === 0) return null;
  const { rows, more } = changedRows(paths);
  return (
    <>
      <div className="jump-presets">
        <span className="sub">Git</span>
        <button className="chip-btn" data-track="Show changed files" aria-pressed={open} onClick={() => setOpen(!open)}>Changed {paths.length}</button>
      </div>
      {open && (
        <section aria-label="Changed in the project">
          <div className="explorer-list">
            {rows.map((r) => (
              <button key={r.path} className="explorer-row" data-track="Open a changed item" title={r.path} onClick={() => (r.kind === "dir" ? onDir(r.path) : onFile(r.path))}>
                <span className={r.kind === "dir" ? "explorer-icon dir" : "explorer-icon"}>{r.kind === "dir" ? <FolderIcon /> : <FileIcon />}</span>
                <span className="explorer-name"><span>{r.path}</span></span>
                <span className="explorer-meta">{r.kind === "dir" ? "new folder" : "changed"}</span>
              </button>
            ))}
          </div>
          {more > 0 && <div className="sub">And {more} more.</div>}
        </section>
      )}
    </>
  );
}
