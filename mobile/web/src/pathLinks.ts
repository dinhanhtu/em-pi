// Opens a project path a reply names in the pane's Explorer (the pure side is in pathLogic.ts).

import { explorerHash, go } from "./router.ts";
import { rememberPlace } from "./explorerMemory.ts";
import type { CodePath } from "./pathLogic.ts";

export function openInExplorer(paneId: string, p: CodePath): void {
  const parent = p.path.includes("/") ? p.path.slice(0, p.path.lastIndexOf("/")) : "";
  rememberPlace(paneId, p.dir ? { dir: p.path, file: null } : { dir: parent, file: p.path });
  go(explorerHash(paneId));
}
