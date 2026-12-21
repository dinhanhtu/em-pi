import { useEffect, useState } from "react";
import { useBarInsets } from "../useBarInsets.ts";
import { androidShared, clearShared, type Shared } from "../android.ts";
import { paneTitle } from "../logic.ts";
import { splitReplyMode } from "../replyMode.ts";
import { go, paneHash } from "../router.ts";
import { stashShare } from "../shareStash.ts";
import type { Pane } from "../types.ts";
import { AgentChip } from "../ui/Chip.tsx";

/** Where another app's "Share to em-pi" lands: pick the agent whose message box gets the pictures and text. Nothing is sent from here. */
export function ShareTarget({ panes, error }: { panes: Pane[] | null; error: string | null }) {
  const app = useBarInsets();
  // undefined while the app is asked; null when it holds nothing.
  const [shared, setShared] = useState<Shared | null | undefined>(undefined);
  useEffect(() => void androidShared().then(setShared), []);
  const agents = (panes ?? []).filter((p) => p.agent);
  const leave = () => {
    clearShared();
    go("#/panes");
  };
  const pick = (p: Pane) => {
    if (shared) stashShare(shared);
    go(paneHash(p.paneId));
  };
  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <h1>Send to…</h1>
        <button onClick={leave}>{shared ? "Discard" : "Close"}</button>
      </header>
      <main className="content">
        {error && <div className="error" role="alert">{error}</div>}
        {shared === null && <div className="notice">Nothing is waiting. Share a picture or text to em-pi from another app.</div>}
        {shared && (
          <div className="card share-preview">
            {shared.files.length > 0 && (
              <div className="attachments">
                {shared.files.map((f) => <img key={f.url} src={f.url} alt="Shared picture" className="share-thumb" />)}
              </div>
            )}
            {shared.text && <p className="snippet">{shared.text.length > 400 ? `${shared.text.slice(0, 400)}…` : shared.text}</p>}
            <p className="sub">Pick an agent. It goes into its message box; nothing is sent until you press Send.</p>
          </div>
        )}
        {shared && panes && agents.length === 0 && <div className="notice">No agent is running in tmux right now.</div>}
        {shared && agents.map((p) => (
          <button className="card search-hit" data-track="Share to a pane" key={p.paneId} onClick={() => pick(p)}>
            <span className="sub">{p.agent && <AgentChip agent={p.agent} />} {paneTitle(p)} · {p.status}</span>
            {!p.name && p.sessionTitle && <span className="sub">{p.sessionTitle}</span>}
            <span className="snippet">{(p.lastPrompt && splitReplyMode(p.lastPrompt).body) || p.preview.split("\n").filter(Boolean).pop() || p.windowName}</span>
          </button>
        ))}
      </main>
    </div>
  );
}
