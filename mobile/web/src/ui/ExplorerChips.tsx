import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { recentFileChips, type ExplorerOrder } from "../explorerLogic.ts";
import { CopyButton } from "./CopyButton.tsx";
import { DownloadLink } from "./DownloadLink.tsx";

const SORT_LABEL: Record<ExplorerOrder, string> = { name: "Name", newest: "Newest", largest: "Largest" };

/** One chip shut; open it lists the choices in its place, and picking one shuts it. */
export function RecentFiles({ recent, onOpen }: { recent: string[]; onOpen: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="chip-btn" data-track="Recent files" aria-expanded={false} onClick={() => setOpen(true)}>Recent {"\u25be"}</button>;
  return (
    <>
      {recentFileChips(recent).map((f) => (
        <button key={f.path} className="chip-btn" data-track="Open a recent file" title={f.path} onClick={() => { setOpen(false); onOpen(f.path); }}>{f.label}</button>
      ))}
      <button className="chip-btn" aria-label="Hide the recent files" onClick={() => setOpen(false)}>{"\u00d7"}</button>
    </>
  );
}

export function SortChoice({ order, onPick }: { order: ExplorerOrder; onPick: (o: ExplorerOrder) => void }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="chip-btn" data-track="Sort folder" aria-expanded={false} aria-label={`Sorted by ${SORT_LABEL[order]}. Tap to change`} onClick={() => setOpen(true)}>{SORT_LABEL[order]} {"\u25be"}</button>;
  return (
    <>
      {(["name", "newest", "largest"] as const).map((o) => (
        <button key={o} className="chip-btn" data-track={`Sort folder by ${o}`} aria-pressed={order === o} onClick={() => { setOpen(false); onPick(o); }}>{SORT_LABEL[o]}</button>
      ))}
      <button className="chip-btn" aria-label="Hide the sort choices" onClick={() => setOpen(false)}>{"\u00d7"}</button>
    </>
  );
}

/** A link the files host serves, only for a file under its root and only when this machine has one set up. */
function LinkButton({ absolute, onDone }: { absolute: string; onDone: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    get<{ url: string | null }>(`/api/file-link?path=${encodeURIComponent(absolute)}`).then((r) => live && setUrl(r.url), () => {});
    return () => void (live = false);
  }, [absolute]);
  return url ? <span onClick={onDone}><CopyButton className="chip-btn" label="Copy link" text={() => url} onError={(m) => window.alert(m)} /></span> : null;
}

/** Copy the path or the text, or download: shut it is one chip, and using one shuts it once its "Copied" has shown. */
export function FileActions({ base, path, absolute, text }: { base: string; path: string; absolute: string | null; text: string | null }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="chip-btn" data-track="File actions" aria-expanded={false} onClick={() => setOpen(true)}>Actions {"\u25be"}</button>;
  const shutIn = (ms: number) => () => void setTimeout(() => setOpen(false), ms);
  return (
    <>
      {absolute && <span onClick={shutIn(1200)}><CopyButton className="chip-btn" label="Copy path" text={() => absolute} onError={(m) => window.alert(m)} /></span>}
      {absolute && <LinkButton absolute={absolute} onDone={shutIn(1200)} />}
      {text !== null && <span onClick={shutIn(1200)}><CopyButton className="chip-btn" label="Copy text" text={() => text} onError={(m) => window.alert(m)} /></span>}
      <span onClick={shutIn(400)}><DownloadLink base={base} path={path} /></span>
      <button className="chip-btn" aria-label="Hide the actions" onClick={() => setOpen(false)}>{"\u00d7"}</button>
    </>
  );
}
