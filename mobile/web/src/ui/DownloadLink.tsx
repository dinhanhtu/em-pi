import { explorerFileHref } from "../explorerLogic.ts";
import { DownloadIcon } from "./icons.tsx";

/**
 * Saves the whole file, whatever the view shows of it (a text file over 200 KB is read in part). `compact` is for a list row, where a
 * word would take the room the file's name needs.
 */
export function DownloadLink({ base, path, compact = false }: { base: string; path: string; compact?: boolean }) {
  const href = explorerFileHref(base, path, "download");
  if (!compact) return <a className="chip-btn" data-track="Download the file" href={href} download>Download</a>;
  return <a className="icon-btn" data-track="Download the file" aria-label={`Download ${path}`} href={href} download><DownloadIcon /></a>;
}
