import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { usePoll, useStoredFlag } from "../hooks.ts";
import { go, paneHash } from "../router.ts";
import { BackIcon } from "../ui/icons.tsx";
import { TermKeys } from "../ui/TermKeys.tsx";

/** A live, typeable terminal on the pane's tmux session: ttyd, started by the server and served through it. */
export function TerminalView({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [jumps, setJumps] = useState(false);
  const [keys, setKeys] = useStoredFlag("term-keys", true); // Esc, Tab, Ctrl, arrows, F-keys: what a phone keyboard lacks

  useEffect(() => {
    setSrc(null);
    setError(null);
    post<{ url: string }>(`/api/panes/${encodeURIComponent(id)}/terminal`)
      .then((r) => setSrc(r.url))
      .catch((err: Error) => setError(err.message));
  }, [id]);

  // tmux shows scrollback after a swipe up in the terminal; Bottom puts the pane back at the live bottom, Top goes to the first line of its history.
  // The buttons sit in the header: floated over the terminal they hid the right end of its first row (the tmux status line).
  const scroll = usePoll<{ scrolled: boolean; canTop: boolean }>(src ? `/api/panes/${encodeURIComponent(id)}/scroll` : null, 1000);
  const jump = (where: "top" | "bottom") => {
    setJumps(false);
    return post(`/api/panes/${encodeURIComponent(id)}/${where}`).then(scroll.reload, (err: Error) => setError(err.message));
  };
  const canTop = !!scroll.data?.canTop;
  const scrolled = !!scroll.data?.scrolled;

  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to pane" onClick={() => go(paneHash(id))}><BackIcon /></button>
        <h1>Terminal<small>{id}</small></h1>
        <button aria-pressed={keys} onClick={() => setKeys(!keys)}>Keys</button>
        {/* One button when only one jump applies; with both, one chip that lists them and shuts once one is used. */}
        {canTop && scrolled && !jumps && <button aria-expanded={false} onClick={() => setJumps(true)}>Jump {"\u25be"}</button>}
        {canTop && (!scrolled || jumps) && <button onClick={() => void jump("top")}>Top</button>}
        {scrolled && (!canTop || jumps) && <button className="primary" onClick={() => void jump("bottom")}>Bottom</button>}
        {canTop && scrolled && jumps && <button aria-label="Hide the list" onClick={() => setJumps(false)}>{"\u00d7"}</button>}
      </header>
      {error && <div className="error" role="alert">Could not open the terminal: {error}</div>}
      {!src && !error && <div className="notice">Starting the terminal…</div>}
      {src && (
        <div className="terminal-wrap">
          <iframe className="terminal-frame" src={src} title={`Terminal for pane ${id}`} allow="clipboard-read; clipboard-write" />
        </div>
      )}
      {src && keys && <TermKeys paneId={id} />}
    </div>
  );
}
