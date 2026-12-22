import { useSyncExternalStore } from "react";
import { isUnreachable, offlineSince, subscribeOffline } from "../offline.ts";
import { timeAgo } from "../logic.ts";

/** Shown while a screen is a saved copy; the next answer from the server takes it away. */
export function OfflineNote() {
  const at = useSyncExternalStore(subscribeOffline, offlineSince);
  const down = useSyncExternalStore(subscribeOffline, isUnreachable);
  if (at === null) return down ? <div className="offline-note" role="status">Dashboard is restarting or unreachable. Reconnecting automatically.</div> : null;
  const ago = timeAgo(at);
  return <div className="offline-note" role="status">Can't reach the server. Showing a copy saved {ago === "now" ? "just now" : `${ago} ago`}.</div>;
}
