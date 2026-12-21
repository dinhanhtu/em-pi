import { useEffect, useState } from "react";
import { openInExplorer, paneRoot } from "../pathLinks.ts";
import { type CodePath, relativeTo } from "../pathLogic.ts";

/** A path in `code`: a tap opens it in the pane's Explorer. An absolute path is a link only once it is known to lie in the pane's project. */
export function PathCode({ pane, code, path }: { pane: string; code: string; path: CodePath }) {
  const [rel, setRel] = useState<CodePath | null>(path.path.startsWith("/") ? null : path);
  useEffect(() => {
    if (!path.path.startsWith("/")) return setRel(path);
    let alive = true;
    void paneRoot(pane).then((root) => alive && setRel(root ? relativeTo(root, path) : null));
    return () => { alive = false; };
  }, [pane, path.path, path.dir]);
  if (!rel) return <code>{code}</code>;
  const open = () => openInExplorer(pane, rel);
  return <code className="path" role="link" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === "Enter" && open()}>{code}</code>;
}
