// Hash routes, kept apart from the browser globals so they are unit-tested with bun.

import type { Route } from "./types.ts";

export function parseHash(hash: string): Route {
  const [, name, id, at, hit, q] = hash.replace(/^#/, "").split("/");
  const arg = id ? decodeURIComponent(id) : "";
  if (name === "pane" && arg) return { name: "pane", id: arg };
  if (name === "terminal" && arg) return { name: "terminal", id: arg };
  if (name === "git" && arg) return { name: "git", id: arg };
  if (name === "session" && arg) {
    const pos = Number(at);
    return at && hit && Number.isSafeInteger(pos) && pos >= 0 ? { name: "session", id: arg, jump: { at: pos, hit: decodeURIComponent(hit), ...(q ? { q: decodeURIComponent(q) } : {}) } } : { name: "session", id: arg };
  }
  if (name === "sessions") return { name: "sessions" };
  if (name === "tasks") return { name: "tasks" };
  if (name === "stats") return { name: "stats" };
  if (name === "devices") return { name: "devices" };
  if (name === "pc") return { name: "pc" };
  if (name === "projects") return { name: "projects" };
  if (name === "pins") return { name: "pins" };
  if (name === "alerts") return { name: "alerts" };
  if (name === "inbox") return { name: "inbox" };
  if (name === "share") return { name: "share" };
  return { name: "panes" };
}

export const paneHash = (id: string): string => `#/pane/${encodeURIComponent(id)}`;

/** A session opened at one message (a pin or a search hit): its position in the file, and the message to outline. */
export const sessionHash = (id: string, at: number, hit: string, q?: string): string =>
  `#/session/${encodeURIComponent(id)}/${at}/${encodeURIComponent(hit)}${q ? `/${encodeURIComponent(q)}` : ""}`;
