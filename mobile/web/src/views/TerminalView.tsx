import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { go, paneHash } from "../router.ts";
import { BackIcon } from "../ui/icons.tsx";

/** A live, typeable terminal on the pane's tmux session: ttyd, started by the server and served through it. */
export function TerminalView({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSrc(null);
    setError(null);
    post<{ url: string }>(`/api/panes/${encodeURIComponent(id)}/terminal`)
      .then((r) => setSrc(r.url))
      .catch((err: Error) => setError(err.message));
  }, [id]);

  // tmux shows scrollback after a swipe up in the terminal; Bottom puts the pane back at the live bottom, Top goes to the first line of its history.
  const scroll = usePoll<{ scrolled: boolean; canTop: boolean }>(src ? `/api/panes/${encodeURIComponent(id)}/scroll` : null, 1000);
  const jump = (where: "top" | "bottom") => post(`/api/panes/${encodeURIComponent(id)}/${where}`).then(scroll.reload, (err: Error) => setError(err.message));

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to pane" onClick={() => go(paneHash(id))}><BackIcon /></button>
        <h1>Terminal<small>{id}</small></h1>
      </header>
      {error && <div className="error" role="alert">Could not open the terminal: {error}</div>}
      {!src && !error && <div className="notice">Starting the terminal…</div>}
      {src && (
        <div className="terminal-wrap">
          <iframe className="terminal-frame" src={src} title={`Terminal for pane ${id}`} allow="clipboard-read; clipboard-write" />
          {scroll.data?.canTop && <button className="latest top primary" onClick={() => void jump("top")}>Top</button>}
          {scroll.data?.scrolled && <button className="latest primary" onClick={() => void jump("bottom")}>Bottom</button>}
        </div>
      )}
    </div>
  );
}
