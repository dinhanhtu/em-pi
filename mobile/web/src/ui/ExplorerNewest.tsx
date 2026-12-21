import { type ReactNode, useEffect, useState } from "react";
import { get } from "../api.ts";
import { sizeLabel, timeAgo } from "../logic.ts";
import { DownloadLink } from "./DownloadLink.tsx";
import { FileIcon } from "./icons.tsx";

interface Newest {
  path: string;
  name: string;
  size: number;
  mtime: number;
}

interface NewestReply {
  files: Newest[];
  truncated: boolean;
}

function NewestRows({ base, files, onFile }: { base: string; files: Newest[]; onFile: (path: string) => void }) {
  return (
    <div className="explorer-list">
      {files.map((f) => (
        <div key={f.path} className="explorer-newest">
          <button className="explorer-row" data-track="Open a newest file" title={f.path} onClick={() => onFile(f.path)}>
            <span className="explorer-icon"><FileIcon /></span>
            <span className="explorer-name"><span>{f.path}</span></span>
            <span className="explorer-meta">{sizeLabel(f.size)} · {timeAgo(f.mtime)}</span>
          </button>
          <DownloadLink base={base} path={f.path} compact />
        </div>
      ))}
    </div>
  );
}

/**
 * The chip and the list for the files written last anywhere in the project, build output included: what a build just made (an APK six
 * folders down) is otherwise found by tapping through every folder. It is read again each time it opens, since a build may have finished.
 * Each row also saves its file, because the file just built is usually wanted on the phone rather than read there.
 */
export function useNewestFiles(base: string, onFile: (path: string) => void): { chip: ReactNode; list: ReactNode } {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState<NewestReply | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setReply(null);
    setError(null);
    get<NewestReply>(`${base}/newest`).then(
      (res) => alive && setReply(res),
      (err: Error) => alive && setError(err.message),
    );
    return () => { alive = false; };
  }, [base, open]);

  const chip = <button className="chip-btn" data-track="Show newest files" aria-pressed={open} onClick={() => setOpen(!open)}>Newest</button>;
  if (!open) return { chip, list: null };
  const files = reply?.files;
  const list = (
    <section aria-label="Newest files in the project">
      {error && <div className="error" role="alert">{error}</div>}
      {!error && !reply && <div className="sub">Looking through the project…</div>}
      {files?.length === 0 && <div className="sub">No files in the project.</div>}
      {files && files.length > 0 && (
        <NewestRows base={base} files={files} onFile={(path) => { setOpen(false); onFile(path); }} />
      )}
      {reply?.truncated && <div className="sub">The project is large: only the first 30,000 files were looked at, so a newer one may be missing.</div>}
    </section>
  );
  return { chip, list };
}
