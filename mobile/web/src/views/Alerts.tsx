import { Fragment, useEffect, useState } from "react";
import { useBarInsets } from "../useBarInsets.ts";
import { useKept } from "../visitState.ts";
import { post } from "../api.ts";
import { markSeen } from "../alertsSeen.ts";
import { usePoll, useScrollPlace } from "../hooks.ts";
import { alertRoute, alertSub, filterAlerts } from "../logic.ts";
import { go } from "../router.ts";
import { dayHeadings } from "../sessionDays.ts";
import { backTabHash } from "../tabMemory.ts";
import type { AlertItem } from "../types.ts";
import { useAsk } from "../ui/AskBox.tsx";
import { OfflineNote } from "../ui/OfflineNote.tsx";
import { SnoozeBar } from "../ui/SnoozeBar.tsx";
import { BackIcon } from "../ui/icons.tsx";
import { SearchField } from "../ui/SearchField.tsx";

const SEARCH_FROM = 4;

/** Every notification of the last week, newest first, including those a snooze or pane mute held back: tap one to open what it was about. */
export function Alerts() {
  const app = useBarInsets();
  const place = useScrollPlace("alerts");
  const list = usePoll<{ alerts: AlertItem[] }>("/api/alerts", 15_000);
  const [error, setError] = useState<string | null>(null);
  const [heldOnly, setHeldOnly] = useKept("alerts.heldOnly", false);
  const [query, setQuery] = useKept("alerts.query", "");
  const { ask, node } = useAsk();
  const snooze = usePoll<{ until: number | null }>("/api/snooze", 120_000);
  const [snoozeOpen, setSnoozeOpen] = useState(false);

  // Looking at the list is what clears the badge on the bell button.
  useEffect(() => {
    if (list.data) markSeen();
  }, [list.data]);

  const clear = async () => {
    if (!(await ask("Clear the list of recent alerts?", "clear the alert list"))) return;
    try {
      await post("/api/alerts/clear");
      list.reload();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const alerts = list.data?.alerts ?? [];
  const heldCount = alerts.filter((a) => a.held || a.muted).length;
  const shown = filterAlerts(alerts, heldOnly, query);
  const filtering = query.trim() !== "";
  const scopedTotal = heldOnly ? heldCount : alerts.length;
  const days = dayHeadings(shown.map((a) => ({ id: a.id, updated: a.at })));

  return (
    <div className="app floating" ref={app}>
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Recent alerts</h1>
        <button aria-expanded={snoozeOpen} onClick={() => setSnoozeOpen(!snoozeOpen)}>Snooze</button>
        {alerts.length > 0 && <button onClick={() => void clear()}>Clear</button>}
      </header>
      {(alerts.length >= SEARCH_FROM || query !== "") && (
        <div className="find-bar">
          <SearchField
            type="search"
            value={query}
            placeholder="Search recent alerts"
            aria-label="Search recent alerts"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            onValue={setQuery} count={shown.length} storeKey="search-recent:alerts" names={() => alerts.map((a) => a.title)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
          />
          {filtering && <span className="find-count" aria-live="polite">{shown.length}/{scopedTotal}</span>}
        </div>
      )}
      <main className="content" ref={place}>
        <OfflineNote />
        <SnoozeBar until={snooze.data?.until ?? null} open={snoozeOpen} reload={snooze.reload} held={heldCount} />
        {(error || list.error) && <div className="error" role="alert">{error ?? list.error}</div>}
        {(heldCount > 0 || heldOnly || filtering) && (
          <div className="toolbar chips" role="group" aria-label="Filter alerts">
            {(heldCount > 0 || heldOnly) && (
              <>
                <button className="chip-btn" data-track="All alerts filter" aria-pressed={!heldOnly} onClick={() => setHeldOnly(false)}>All · {alerts.length}</button>
                <button className="chip-btn" data-track="Held alerts filter" aria-pressed={heldOnly} onClick={() => setHeldOnly(true)}>Held · {heldCount}</button>
              </>
            )}
            {(heldOnly || filtering) && <button type="button" className="chip-btn" onClick={() => (setHeldOnly(false), setQuery(""))}>Clear filters</button>}
          </div>
        )}
        {list.data && alerts.length === 0 && <div className="notice">No alerts in the last week.</div>}
        {list.data && alerts.length > 0 && shown.length === 0 && <div className="notice">{filtering ? "No matching alerts." : "No held alerts."}</div>}
        {shown.map((a) => {
          const target = alertRoute(a);
          return (
            <Fragment key={a.id}>
              {days.has(a.id) && <h3 className="sessions-sum day-head">{days.get(a.id)}</h3>}
              <button data-track="Open an alert" className={`card search-hit alert-row${a.held || a.muted ? " held" : ""}`} disabled={!target} onClick={() => target && go(target)}>
                <span className="sub">{alertSub(a)}</span>
                <span className="snippet"><strong>{a.title}</strong>{a.body ? ` · ${a.body}` : ""}</span>
              </button>
            </Fragment>
          );
        })}
      </main>
      {node}
    </div>
  );
}
