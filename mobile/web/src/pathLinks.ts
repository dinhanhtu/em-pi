// Opens a project path a reply names in the pane's Explorer (the pure side is in pathLogic.ts).

import { explorerHash, go } from "./router.ts";
import { rememberPlace } from "./explorerMemory.ts";
import { get } from "./api.ts";
import type { ExplorerDir } from "./explorerLogic.ts";
import type { CodePath } from "./pathLogic.ts";

const roots = new Map<string, Promise<string | null>>();

/** The pane's project folder on disk, asked once per pane; null while the server cannot say. */
export function paneRoot(paneId: string): Promise<string | null> {
  let r = roots.get(paneId);
  if (!r) {
    r = get<ExplorerDir>(`/api/panes/${encodeURIComponent(paneId)}/explorer`).then((d) => d.root, () => (roots.delete(paneId), null));
    roots.set(paneId, r);
  }
  return r;
}

export function openInExplorer(paneId: string, p: CodePath): void {
  const parent = p.path.includes("/") ? p.path.slice(0, p.path.lastIndexOf("/")) : "";
  rememberPlace(paneId, p.dir ? { dir: p.path, file: null } : { dir: parent, file: p.path });
  go(explorerHash(paneId));
}
