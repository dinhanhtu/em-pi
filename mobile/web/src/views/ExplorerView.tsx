import { useEffect, useMemo, useRef, useState } from "react";
import { get } from "../api.ts";
import { usePoll, useRecent, useScrollTarget } from "../hooks.ts";
import {
  absolutePath,
  explorerCrumbs,
  entriesForPath,
  explorerScrollKey,
  filterExplorerEntries,
  isChanged,
  parentDirPath,
  explorerRecentKey,
  soleChildDir,
  sortExplorerEntries,
  type ExplorerDir,
  type ExplorerOrder,
  type ExplorerFile,
} from "../explorerLogic.ts";
import { recallPlace, recallSort, recallWrap, rememberPlace, rememberSort, rememberWrap } from "../explorerMemory.ts";
import { explorerHash, go, paneHash } from "../router.ts";
import type { Pane } from "../types.ts";
import { ActivityStrip } from "../ui/ActivityStrip.tsx";
import { RecentFiles, SortChoice } from "../ui/ExplorerChips.tsx";
import { ExplorerFileView } from "../ui/ExplorerFileView.tsx";
import { ExplorerRow } from "../ui/ExplorerRow.tsx";
import { ExplorerChanged } from "../ui/ExplorerChanged.tsx";
import { ExplorerFind } from "../ui/ExplorerFind.tsx";
import { useNewestFiles } from "../ui/ExplorerNewest.tsx";
import { SearchField } from "../ui/SearchField.tsx";
import { BackIcon, FolderIcon } from "../ui/icons.tsx";

const SEARCH_FROM = 8;
// A symlink back into its own folder would otherwise be followed for ever.
const MAX_CHAIN = 12;

/** Browse the pane project's folders and files, and inspect file contents on tap. */
export function ExplorerView({ id }: { id: string }) {
  const base = `/api/panes/${encodeURIComponent(id)}/explorer`;
  const pane = usePoll<Pane[]>("/api/panes", 10_000).data?.find((p) => p.paneId === id);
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
      {/* Left out over an open file, which wants the whole height to read. */}
      {pane && !openFile && <div className="explorer-agents"><ActivityStrip pane={pane} /></div>}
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
        <ExplorerFileView
          base={base}
          body={body}
          path={openFile}
          absolute={dir ? absolutePath(dir.root, openFile) : null}
          data={fileData}
          error={fileError}
          raw={raw}
          onRaw={setRaw}
          changed={isChanged(changed, { path: openFile, kind: "file" })}
          diffOpen={diffOf === openFile}
          onDiff={(on: boolean) => setDiffOf(on ? openFile : null)}
          wrap={wrap}
          onWrap={(w: boolean) => { setWrap(w); rememberWrap(w); }}
          onTail={() => setTailOf(fileData?.tail ? null : openFile)}
          onBack={() => { setOpenFile(null); setFileError(null); }}
        />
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
            {shown.map((entry) => <ExplorerRow key={entry.path} entry={entry} changed={isChanged(changed, entry)} onDir={() => navigateDir(entry.path, true)} onFile={() => setOpenFile(entry.path)} />)}
          </div>
          {dir?.truncated && <div className="sub">Showing the first {entries.length} items.</div>}
          <ExplorerFind base={base} query={query} here={entries} onDir={(path) => navigateDir(path, true)} onFile={(path) => { setQuery(""); openAt(path); }} />
        </div>
      )}
    </div>
  );
}
