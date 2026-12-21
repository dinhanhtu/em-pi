import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../api.ts";
import { useRecent, useScrollTarget } from "../hooks.ts";
import {
  absolutePath,
  explorerCrumbs,
  entriesForPath,
  explorerFileHref,
  explorerScrollKey,
  filterExplorerEntries,
  isChanged,
  isImagePath,
  isMarkdownPath,
  parentDirPath,
  explorerRecentKey,
  recentFileChips,
  soleChildDir,
  sortExplorerEntries,
  splitFileName,
  type ExplorerDir,
  type ExplorerOrder,
  type ExplorerFile,
} from "../explorerLogic.ts";
import { recallPlace, recallSort, recallWrap, rememberPlace, rememberSort, rememberWrap } from "../explorerMemory.ts";
import { sizeLabel, timeAgo } from "../logic.ts";
import { explorerHash, go, paneHash } from "../router.ts";
import { CopyButton } from "../ui/CopyButton.tsx";
import { DownloadLink } from "../ui/DownloadLink.tsx";
import { GitDiff } from "../ui/GitDiff.tsx";
import { ExplorerChanged } from "../ui/ExplorerChanged.tsx";
import { ExplorerFind } from "../ui/ExplorerFind.tsx";
import { useNewestFiles } from "../ui/ExplorerNewest.tsx";
import { SearchField } from "../ui/SearchField.tsx";
import { Markdown } from "../ui/Markdown.tsx";
import { BackIcon, FileIcon, FolderIcon } from "../ui/icons.tsx";

const SEARCH_FROM = 8;
// A symlink back into its own folder would otherwise be followed for ever.
const MAX_CHAIN = 12;

const SORT_LABEL: Record<ExplorerOrder, string> = { name: "Name", newest: "Newest", largest: "Largest" };

/** One chip shut; open it lists the choices in its place, and picking one shuts it. */
function RecentFiles({ recent, onOpen }: { recent: string[]; onOpen: (path: string) => void }) {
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

function SortChoice({ order, onPick }: { order: ExplorerOrder; onPick: (o: ExplorerOrder) => void }) {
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
function FileActions({ base, path, absolute, text }: { base: string; path: string; absolute: string | null; text: string | null }) {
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

/** Browse the pane project's folders and files, and inspect file contents on tap. */
export function ExplorerView({ id }: { id: string }) {
  const base = `/api/panes/${encodeURIComponent(id)}/explorer`;
  const [start] = useState(() => recallPlace(id));
  // A kept folder that was deleted since is answered once by the root, not by an error with no way out.
  const restoring = useRef(start.dir !== "");
  const [dirPath, setDirPath] = useState(start.dir);
  const [dir, setDir] = useState<ExplorerDir | null>(null);
  const [loadedPath, setLoadedPath] = useState<string | null>(null);
  const [dirError, setDirError] = useState<string | null>(null);
  const [loadingDir, setLoadingDir] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  // Steps left to follow a chain of folders that each hold only one folder; set by tapping a folder, never by going up.
  const chain = useRef(0);

  const [changed, setChanged] = useState<string[]>([]);
  // Kept per project, not per pane: the same project's other panes (and the pane that replaced a restarted one) offer the same files.
  const root = dir?.root ?? null;
  const [recent, remember] = useRecent(explorerRecentKey(root));
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<ExplorerOrder>(recallSort);
  const [openFile, setOpenFile] = useState<string | null>(start.file);
  // A file picked from a list (newest, changed, found, recent) may sit in another folder; the crumbs and the way back must follow it there.
  const openAt = (path: string) => { setDirPath(parentDirPath(path) ?? ""); setOpenFile(path); };
  const newest = useNewestFiles(base, openAt);
  const [fileData, setFileData] = useState<ExplorerFile | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  // The file the place memory reopened; if it was deleted since, the folder is shown with a word, not an error on a file nobody chose.
  const keptFile = useRef(start.file);
  const [goneFile, setGoneFile] = useState<string | null>(null);
  const [raw, setRaw] = useState(false);
  const [diffOf, setDiffOf] = useState<string | null>(null);
  const [wrap, setWrap] = useState(recallWrap);
  // The file whose last 200 KB was asked for; naming the file means a different file opens from its start again.
  const [tailOf, setTailOf] = useState<string | null>(null);
  const wantTail = openFile !== null && tailOf === openFile;

  useEffect(() => {
    let alive = true;
    setLoadingDir(true);
    setDirError(null);
    const qs = dirPath ? `?path=${encodeURIComponent(dirPath)}` : "";
    get<ExplorerDir>(`${base}${qs}`).then(
      (res) => {
        if (!alive) return;
        const inner = chain.current > 0 ? soleChildDir(res) : null;
        if (inner !== null) {
          chain.current -= 1;
          setDirPath(inner);
          return;
        }
        chain.current = 0;
        setDir(res);
        setLoadedPath(dirPath);
        setLoadingDir(false);
        restoring.current = false;
      },
      (err: Error) => {
        if (!alive) return;
        if (restoring.current) {
          restoring.current = false;
          setOpenFile(null);
          setDirPath("");
          return;
        }
        setDirError(err.message);
        setLoadingDir(false);
      },
    );
    return () => { alive = false; };
  }, [base, dirPath, reloadTick]);

  // A failed read only means no marks.
  useEffect(() => {
    let alive = true;
    get<{ paths: string[] }>(`${base}/changed`).then((res) => alive && setChanged(res.paths), () => {});
    return () => { alive = false; };
  }, [base, reloadTick]);

  useEffect(() => {
    setFileData(null);
    setFileError(null);
    setRaw(false);
    if (!openFile) return;
    setGoneFile(null);
    let alive = true;
    const kept = keptFile.current === openFile;
    keptFile.current = null;
    get<ExplorerFile>(`${base}/file?path=${encodeURIComponent(openFile)}${wantTail ? "&tail=1" : ""}`).then(
      (res) => alive && setFileData(res),
      (err: Error & { status?: number }) => {
        if (!alive) return;
        if (kept && err.status === 404) {
          setGoneFile(openFile);
          setOpenFile(null);
        } else setFileError(err.message);
      },
    );
    return () => { alive = false; };
  }, [base, openFile, wantTail, reloadTick]);

  useEffect(() => {
    if (openFile && root) remember(openFile);
  }, [openFile, root, remember]);

  useEffect(() => {
    if (!restoring.current) rememberPlace(id, { dir: dirPath, file: openFile });
  }, [id, dirPath, openFile]);

  const navigateDir = (nextPath: string, descend = false) => {
    chain.current = descend ? MAX_CHAIN : 0;
    setOpenFile(null);
    setGoneFile(null);
    setQuery("");
    setDirPath(nextPath);
  };

  const entries = entriesForPath(dir, loadedPath, dirPath);
  const stale = loadedPath !== dirPath;
  const shown = useMemo(() => sortExplorerEntries(filterExplorerEntries(entries, query), order), [entries, query, order]);
  const filtering = query.trim() !== "";
  // Going into a folder or a file and coming back leaves the list where it was; a file always opens at its top.
  const body = useRef<HTMLDivElement | null>(null);
  useScrollTarget(body, explorerScrollKey(id, dirPath, openFile !== null, !stale));
  // A log is read from its newest line, so the end of it is what shows first.
  const showingTail = fileData?.tail === true;
  useEffect(() => {
    if (showingTail && body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [showingTail, fileData]);
  const crumbs = explorerCrumbs(dir?.rootName ?? id, dir?.path ?? dirPath);
  const up = parentDirPath(dir?.path ?? dirPath);

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to pane" onClick={() => go(paneHash(id))}><BackIcon /></button>
        <h1>Explorer<small>{dir?.rootName ?? id}</small></h1>
        <button data-track="Refresh explorer" onClick={() => setReloadTick((n) => n + 1)}>Refresh</button>
      </header>
      <nav className="explorer-crumbs" aria-label="Breadcrumbs">
        <ol>
          {crumbs.map((c, i) => {
            const current = i === crumbs.length - 1 && !openFile;
            return (
              <li key={c.path || "__root__"}>
                <a
                  href={explorerHash(id)}
                  aria-current={current ? "page" : undefined}
                  data-track="Explorer breadcrumb"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateDir(c.path);
                  }}
                >
                  {c.label}
                </a>
              </li>
            );
          })}
          {openFile && (
            <li>
              <a
                href={explorerHash(id)}
                aria-current="page"
                onClick={(e) => e.preventDefault()}
              >
                {openFile.split("/").pop()}
              </a>
            </li>
          )}
        </ol>
      </nav>
      {dirError && <div className="error" role="alert">{dirError}</div>}

      {openFile ? (
        <div className="explorer-body" ref={body}>
          <div className="git-section-head">
            <button data-track="Back to folder" onClick={() => { setOpenFile(null); setFileError(null); }}>{"\u2039"} Folder</button>
            <h2 className="doc-path">{openFile}</h2>
            <FileActions base={base} path={openFile} absolute={dir ? absolutePath(dir.root, openFile) : null} text={fileData && !fileData.binary ? fileData.text : null} />
            {fileData && isMarkdownPath(openFile) && !fileData.binary && (
              <button aria-pressed={raw} onClick={() => setRaw(!raw)}>{raw ? "Preview" : "Raw"}</button>
            )}
          </div>
          {fileError && <div className="error" role="alert">{fileError}</div>}
          {!fileData && !fileError && <div className="notice">Loading…</div>}
          {fileData && isImagePath(openFile) && (
            <div className="explorer-image-wrap">
              <img
                className="explorer-image"
                src={explorerFileHref(base, openFile, "inline")}
                alt={openFile.split("/").pop() ?? openFile}
                loading="lazy"
              />
              <div className="explorer-file-meta">
                <span>{sizeLabel(fileData.size)} · {timeAgo(fileData.mtime)}</span>
              </div>
            </div>
          )}
          {fileData && fileData.binary && !isImagePath(openFile) && (
            <div className="notice">
              Binary file ({sizeLabel(fileData.size)}). Cannot display as text.{" "}
              <DownloadLink base={base} path={openFile} />
            </div>
          )}
          {fileData && !fileData.binary && !isImagePath(openFile) && (
            <>
              <div className="explorer-file-meta">
                <span>{sizeLabel(fileData.size)} · {timeAgo(fileData.mtime)}</span>
                <span className="explorer-file-actions">
                  {isChanged(changed, { path: openFile, kind: "file" }) && (
                    <button className="chip-btn" data-track="Show the file's changes" aria-pressed={diffOf === openFile} onClick={() => setDiffOf(diffOf === openFile ? null : openFile)}>Changes</button>
                  )}
                  {!(isMarkdownPath(openFile) && !raw) && (
                    <button
                      className="chip-btn"
                      data-track="Wrap long lines"
                      aria-pressed={wrap}
                      onClick={() => { setWrap(!wrap); rememberWrap(!wrap); }}
                    >
                      Wrap
                    </button>
                  )}
                </span>
              </div>
              {diffOf === openFile ? (
                <GitDiff url={`${base}/diff?path=${encodeURIComponent(openFile)}`} path={openFile} />
              ) : isMarkdownPath(openFile) && !raw ? (
                <div className="msg assistant md-file">
                  <Markdown text={fileData.text} />
                </div>
              ) : (
                <pre className={wrap ? "explorer-code wrap" : "explorer-code"}>{fileData.text || "(empty file)"}</pre>
              )}
              {fileData.truncated && (
                <div className="sub">
                  {fileData.tail ? "Showing the last 200 KB." : "Cut at 200 KB."}{" "}
                  <button className="chip-btn" data-track={fileData.tail ? "Show the file start" : "Show the file end"} onClick={() => setTailOf(fileData.tail ? null : openFile)}>
                    {fileData.tail ? "Show the start" : "Show the end"}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="explorer-body" ref={body}>
          <div className="find-bar">
            <SearchField
              value={query}
              onValue={setQuery}
              count={shown.length}
              names={() => entries.map((e) => e.name)}
              storeKey="search-recent:explorer"
              placeholder="Find a file or folder in the project"
              aria-label="Find a file or folder"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            />
            {filtering && <span className="find-count" aria-live="polite">{shown.length}/{entries.length}</span>}
          </div>
          {!filtering && (
            <ExplorerChanged
              paths={changed}
              onDir={(path) => navigateDir(path, true)}
              onFile={openAt}
              lead={recent.length > 0 ? <RecentFiles recent={recent} onOpen={openAt} /> : undefined}
              trail={<>{entries.length >= SEARCH_FROM && <SortChoice order={order} onPick={(o) => { setOrder(o); rememberSort(o); }} />}{newest.chip}</>}
              below={newest.list}
            />
          )}
          {goneFile && <div className="notice">{goneFile.split("/").pop()} is no longer there.</div>}
          {loadingDir && stale && <div className="notice">Reading folder…</div>}
          {!loadingDir && !dirError && !stale && entries.length === 0 && <div className="notice">This folder is empty.</div>}
          {entries.length > 0 && filtering && shown.length === 0 && <div className="notice">Nothing in this folder matches.</div>}
          <div className="explorer-list">
            {up !== null && !filtering && (
              <button className="explorer-row" data-track="Up one folder" onClick={() => navigateDir(up)}>
                <span className="explorer-icon"><FolderIcon /></span>
                <span className="explorer-name"><span>..</span></span>
                <span className="explorer-meta">parent</span>
              </button>
            )}
            {shown.map((entry) => {
              if (entry.kind === "dir") {
                return (
                  <button
                    key={entry.path}
                    className="explorer-row"
                    data-track="Open a folder"
                    title={entry.name}
                    onClick={() => navigateDir(entry.path, true)}
                  >
                    <span className="explorer-icon dir"><FolderIcon /></span>
                    <span className="explorer-name"><span>{entry.name}</span></span>
                    {isChanged(changed, entry) && <span className="explorer-changed" role="img" aria-label="Changed">{"\u25cf"}</span>}
                    <span className="explorer-meta">{entry.symlink ? "link · folder" : "folder"}</span>
                  </button>
                );
              }
              const { stem, ext } = splitFileName(entry.name);
              return (
                <button
                  key={entry.path}
                  className="explorer-row"
                  data-track="Open a file"
                  title={entry.name}
                  onClick={() => setOpenFile(entry.path)}
                >
                  <span className="explorer-icon"><FileIcon /></span>
                  <span className="explorer-name"><span>{stem}</span>{ext}</span>
                  {isChanged(changed, entry) && <span className="explorer-changed" role="img" aria-label="Changed">{"\u25cf"}</span>}
                  <span className="explorer-meta">{sizeLabel(entry.size)} · {timeAgo(entry.mtime)}</span>
                </button>
              );
            })}
          </div>
          {dir?.truncated && <div className="sub">Showing the first {entries.length} items.</div>}
          <ExplorerFind base={base} query={query} here={entries} onDir={(path) => navigateDir(path, true)} onFile={(path) => { setQuery(""); openAt(path); }} />
        </div>
      )}
    </div>
  );
}
