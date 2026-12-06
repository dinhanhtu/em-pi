import { useEffect, useState } from "react";
import { parseHash } from "./hash.ts";
import type { Route } from "./types.ts";

export { sessionHash } from "./hash.ts";

export const go = (path: string): void => {
  location.hash = path;
};

export const terminalHash = (id: string): string => `#/terminal/${encodeURIComponent(id)}`;
export const gitHash = (id: string): string => `#/git/${encodeURIComponent(id)}`;
export const paneHash = (id: string): string => `#/pane/${encodeURIComponent(id)}`;

/** Notification links arrive as /?pane=%12 the daily summary opens /?view=stats, and the Android app opens /?share=1 after another app shared something: turn that into a hash route once. */
export function adoptDeepLink(): void {
  const params = new URLSearchParams(location.search);
  const pane = params.get("pane");
  if (pane) history.replaceState(null, "", `/${paneHash(pane)}`);
  else if (params.get("share")) history.replaceState(null, "", "/#/share");
  else if (params.get("view") === "stats") history.replaceState(null, "", "/#/stats");
  else if (params.get("view") === "inbox") history.replaceState(null, "", "/#/inbox");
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
