import { useEffect, useState } from "react";
import type { Route } from "./types.ts";

export function parseHash(hash: string): Route {
  const [, name, id] = hash.replace(/^#/, "").split("/");
  const arg = id ? decodeURIComponent(id) : "";
  if (name === "pane" && arg) return { name: "pane", id: arg };
  if (name === "terminal" && arg) return { name: "terminal", id: arg };
  if (name === "session" && arg) return { name: "session", id: arg };
  if (name === "sessions") return { name: "sessions" };
  if (name === "tasks") return { name: "tasks" };
  if (name === "stats") return { name: "stats" };
  if (name === "devices") return { name: "devices" };
  if (name === "projects") return { name: "projects" };
  return { name: "panes" };
}

export const go = (path: string): void => {
  location.hash = path;
};

export const terminalHash = (id: string): string => `#/terminal/${encodeURIComponent(id)}`;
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
