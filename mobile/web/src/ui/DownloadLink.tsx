import { explorerFileHref } from "../explorerLogic.ts";

/** Saves the whole file, whatever the view shows of it (a text file over 200 KB is read in part). */
export function DownloadLink({ base, path }: { base: string; path: string }) {
  return <a className="chip-btn" data-track="Download the file" href={explorerFileHref(base, path, "download")} download>Download</a>;
}
