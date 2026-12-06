import { useEffect, useState } from "react";
import { post } from "../api.ts";
import { markSeen } from "../alertsSeen.ts";
import { usePoll } from "../hooks.ts";
import { alertSub } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import type { AlertItem } from "../types.ts";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { BackIcon } from "../ui/icons.tsx";

/** Every notification of the last week, newest first, including those a snooze held back: tap one to open what it was about. */
export function Alerts() {
  const list = usePoll<{ alerts: AlertItem[] }>("/api/alerts", 15_000);
  const [error, setError] = useState<string | null>(null);

  // Looking at the list is what clears the badge on the moon button.
  useEffect(() => {
    if (list.data) markSeen();
  }, [list.data]);

  const clear = async () => {
    if (!window.confirm("Clear the list of recent alerts?")) return;
    try {
      await post("/api/alerts/clear");
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const open = (a: AlertItem) => (a.paneId ? go(paneHash(a.paneId)) : a.view === "stats" ? go("#/stats") : undefined);

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>Recent alerts</h1>
        {list.data && list.data.alerts.length > 0 && <button onClick={() => void clear()}>Clear</button>}
      </header>
      <main className="content">
        <OfflineNote />
        {(error || list.error) && <div className="error" role="alert">{error ?? list.error}</div>}
        {list.data?.alerts.length === 0 && <div className="notice">No alerts in the last week.</div>}
        {list.data?.alerts.map((a) => (
          <button key={a.id} className={`card search-hit alert-row${a.held || a.muted ? " held" : ""}`} disabled={!a.paneId && !a.view} onClick={() => open(a)}>
            <span className="sub">{alertSub(a)}</span>
            <span className="snippet"><strong>{a.title}</strong>{a.body ? ` · ${a.body}` : ""}</span>
          </button>
        ))}
      </main>
    </div>
  );
}
