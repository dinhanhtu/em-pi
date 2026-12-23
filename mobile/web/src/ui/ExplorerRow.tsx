import { splitFileName, type ExplorerEntry } from "../explorerLogic.ts";
import { sizeLabel, timeAgo } from "../logic.ts";
import { FileIcon, FolderIcon } from "./icons.tsx";

const Changed = () => <span className="explorer-changed" role="img" aria-label="Changed">{"\u25cf"}</span>;

/** One line of a folder listing: a folder to go into or a file to open. */
export function ExplorerRow({ entry, changed, onDir, onFile }: { entry: ExplorerEntry; changed: boolean; onDir: () => void; onFile: () => void }) {
  if (entry.kind === "dir") {
    return (
      <button className="explorer-row" data-track="Open a folder" title={entry.name} onClick={onDir}>
        <span className="explorer-icon dir"><FolderIcon /></span>
        <span className="explorer-name"><span>{entry.name}</span></span>
        {changed && <Changed />}
        <span className="explorer-meta">{entry.symlink ? "link · folder" : "folder"}</span>
      </button>
    );
  }
  const { stem, ext } = splitFileName(entry.name);
  return (
    <button className="explorer-row" data-track="Open a file" title={entry.name} onClick={onFile}>
      <span className="explorer-icon"><FileIcon /></span>
      <span className="explorer-name"><span>{stem}</span>{ext}</span>
      {changed && <Changed />}
      <span className="explorer-meta">{sizeLabel(entry.size)} · {timeAgo(entry.mtime)}</span>
    </button>
  );
}
