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

/** Notification links arrive as /?pane=%12: turn that into a hash route once. */
export function adoptDeepLink(): void {
  const pane = new URLSearchParams(location.search).get("pane");
  if (!pane) return;
  history.replaceState(null, "", `/${paneHash(pane)}`);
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
