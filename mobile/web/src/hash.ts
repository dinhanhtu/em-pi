// Hash routes, kept apart from the browser globals so they are unit-tested with bun.

import type { Route } from "./types.ts";

// A link a chat app flattened can carry an invalid escape ("%99"); fall back to the raw segment so the
// view can report a bad link instead of the router throwing on first render.
const decodeSeg = (seg: string): string => {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
};

export function parseHash(hash: string): Route {
  const [, name, id, at, hit, q] = hash.replace(/^#/, "").split("/");
  const arg = id ? decodeSeg(id) : "";
  if (name === "pane" && arg) return { name: "pane", id: arg };
  if (name === "terminal" && arg) return { name: "terminal", id: arg };
  if (name === "console") return arg ? { name: "console", id: arg } : { name: "globalConsole" };
  if (name === "git" && arg) return { name: "git", id: arg };
  if (name === "explorer" && arg) return { name: "explorer", id: arg };
  if (name === "session" && arg) {
    const pos = Number(at);
    return at && hit && Number.isSafeInteger(pos) && pos >= 0 ? { name: "session", id: arg, jump: { at: pos, hit: decodeSeg(hit), ...(q ? { q: decodeSeg(q) } : {}) } } : { name: "session", id: arg };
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
  if (name === "monitor") return { name: "monitor" };
  if (name === "share") return { name: "share" };
  return { name: "panes" };
}

export const paneHash = (id: string): string => `#/pane/${encodeURIComponent(id)}`;

/** A session opened at one message (a pin or a search hit): its position in the file, and the message to outline. */
export const sessionHash = (id: string, at: number, hit: string, q?: string): string =>
  `#/session/${encodeURIComponent(id)}/${at}/${encodeURIComponent(hit)}${q ? `/${encodeURIComponent(q)}` : ""}`;
