import type { RefObject } from "react";
import { explorerFileHref, isImagePath, isMarkdownPath, type ExplorerFile } from "../explorerLogic.ts";
import { sizeLabel, timeAgo } from "../logic.ts";
import { DownloadLink } from "./DownloadLink.tsx";
import { FileActions } from "./ExplorerChips.tsx";
import { GitDiff } from "./GitDiff.tsx";
import { Markdown } from "./Markdown.tsx";

interface Props {
  base: string;
  body: RefObject<HTMLDivElement | null>;
  path: string;
  absolute: string | null;
  data: ExplorerFile | null;
  error: string | null;
  raw: boolean;
  onRaw: (raw: boolean) => void;
  /** The file has uncommitted changes, so its diff can be asked for. */
  changed: boolean;
  diffOpen: boolean;
  onDiff: (open: boolean) => void;
  wrap: boolean;
  onWrap: (wrap: boolean) => void;
  /** Swap between the start of a file cut at 200 KB and its end. */
  onTail: () => void;
  onBack: () => void;
}

/** One opened file: its text, image, markdown preview or diff, with the chips that act on it. */
export function ExplorerFileView({ base, body, path, absolute, data, error, raw, onRaw, changed, diffOpen, onDiff, wrap, onWrap, onTail, onBack }: Props) {
  return (
    <div className="explorer-body" ref={body}>
      <div className="git-section-head">
        <button data-track="Back to folder" onClick={onBack}>{"\u2039"} Folder</button>
        <h2 className="doc-path">{path}</h2>
        <FileActions base={base} path={path} absolute={absolute} text={data && !data.binary ? data.text : null} />
        {data && isMarkdownPath(path) && !data.binary && (
          <button aria-pressed={raw} onClick={() => onRaw(!raw)}>{raw ? "Preview" : "Raw"}</button>
        )}
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {!data && !error && <div className="notice">Loading…</div>}
      {data && isImagePath(path) && (
        <div className="explorer-image-wrap">
          <img
            className="explorer-image"
            src={explorerFileHref(base, path, "inline")}
            alt={path.split("/").pop() ?? path}
            loading="lazy"
          />
          <div className="explorer-file-meta">
            <span>{sizeLabel(data.size)} · {timeAgo(data.mtime)}</span>
          </div>
        </div>
      )}
      {data && data.binary && !isImagePath(path) && (
        <div className="notice">
          Binary file ({sizeLabel(data.size)}). Cannot display as text.{" "}
          <DownloadLink base={base} path={path} />
        </div>
      )}
      {data && !data.binary && !isImagePath(path) && (
        <>
          <div className="explorer-file-meta">
            <span>{sizeLabel(data.size)} · {timeAgo(data.mtime)}</span>
            <span className="explorer-file-actions">
              {changed && (
                <button className="chip-btn" data-track="Show the file's changes" aria-pressed={diffOpen} onClick={() => onDiff(!diffOpen)}>Changes</button>
              )}
              {!(isMarkdownPath(path) && !raw) && (
                <button
                  className="chip-btn"
                  data-track="Wrap long lines"
                  aria-pressed={wrap}
                  onClick={() => onWrap(!wrap)}
                >
                  Wrap
                </button>
              )}
            </span>
          </div>
          {diffOpen ? (
            <GitDiff url={`${base}/diff?path=${encodeURIComponent(path)}`} path={path} />
          ) : isMarkdownPath(path) && !raw ? (
            <div className="msg assistant md-file">
              <Markdown text={data.text} />
            </div>
          ) : (
            <pre className={wrap ? "explorer-code wrap" : "explorer-code"}>{data.text || "(empty file)"}</pre>
          )}
          {data.truncated && (
            <div className="sub">
              {data.tail ? "Showing the last 200 KB." : "Cut at 200 KB."}{" "}
              <button className="chip-btn" data-track={data.tail ? "Show the file start" : "Show the file end"} onClick={onTail}>
                {data.tail ? "Show the start" : "Show the end"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
