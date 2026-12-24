import { useEffect, useState } from "react";
import { paneHash, parseHash, sessionHash } from "./hash.ts";
import { landingTab } from "./tabMemory.ts";
import type { Route } from "./types.ts";

export { paneHash, sessionHash };

export const go = (path: string): void => {
  location.hash = path;
};

export const terminalHash = (id: string): string => `#/terminal/${encodeURIComponent(id)}`;
export const consoleHash = (id: string): string => `#/console/${encodeURIComponent(id)}`;
/** The Console that belongs to no pane: reachable from any screen, it runs in a project picked from the list. */
export const globalConsoleHash = "#/console";
export const gitHash = (id: string): string => `#/git/${encodeURIComponent(id)}`;
export const explorerHash = (id: string): string => `#/explorer/${encodeURIComponent(id)}`;

/** Notification links arrive as /?pane=%12 the daily summary opens /?view=stats, and the Android app opens /?share=1 after another app shared something: turn that into a hash route once.
 * With no link and no hash — the app opened fresh — land on the tab you last stood on instead of Panes. */
export function adoptDeepLink(): void {
  const params = new URLSearchParams(location.search);
  const pane = params.get("pane");
  if (pane) history.replaceState(null, "", `/${paneHash(pane)}`);
  else if (params.get("share")) history.replaceState(null, "", "/#/share");
  else if (params.get("view") === "stats") history.replaceState(null, "", "/#/stats");
  else if (params.get("view") === "inbox") history.replaceState(null, "", "/#/inbox");
  else if (params.get("view") === "monitor") history.replaceState(null, "", "/#/monitor");
  else if (!location.hash) {
    const tab = landingTab();
    if (tab && tab !== "panes") history.replaceState(null, "", `/#/${tab}`); // Panes is where an empty hash already goes
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}
