// Pure logic for the router proposal card (phone web). No DOM, no fetch: what to show, what a
// Confirm means in terms of the routes that already exist, and when a proposal has gone stale.
// Execution here is only a description — the caller performs it through the normal send/open paths.

export interface Proposal {
  state: "proposed" | "none" | "off";
  reason: "down" | "busy" | "timeout" | "reject" | "error" | null;
  tookMs: number;
  decision: Record<string, unknown> | null;
  label: string | null;
  id: string;
  execPane: string | null;
  danger: "safe" | "confirm";
}

/** `GET /api/router/status`: the cached probe of the host model server and how many decisions were collected. */
export interface RouterStatus {
  up: boolean;
  lastError: string | null;
  p50Ms: number | null;
  lastAt: number;
  rows: number;
}

/** The one-line health readout, the same words on the phone's steward settings and in the text client's Route box. */
export const healthLine = (s: RouterStatus): string =>
  s.up ? `router up · p50 ${s.p50Ms ?? "—"} ms · ${s.rows} decisions collected` : `router down (${s.lastError ?? "not probed"})`;

export interface Exec {
  kind: "send" | "open" | "doc" | "call";
  url: string;
  method: "POST" | "GET";
  body?: Record<string, unknown>;
  /** For doc: the pane whose git route reads the file. */
  pane?: string;
  doc?: string;
}

/** Route is offered on the paneless box while the router is up — never inside an open pane (FR-007, UI-012). */
export const showRoute = (up: boolean, paneChosen: boolean): boolean => up && !paneChosen;

const REASONS: Record<"none" | "down" | "busy" | "timeout" | "reject" | "error", string> = {
  none: "The router had no proposal. Ask or send as usual.",
  down: "The router is off right now.",
  busy: "Already routing a message.",
  timeout: "The model took too long. Send it yourself.",
  reject: "The answer named nothing that exists. Send it yourself.",
  error: "The router hit an error. Send it yourself.",
};
export const reasonLine = (p: Proposal): string => (p.state === "none" ? REASONS.none : REASONS[p.reason ?? "error"]);

/** The first `skip` words were addressing, not instruction; the agent receives what is left (BL-016). */
export const dropWords = (text: string, skip: number): string => {
  const words = text.trim().split(/\s+/);
  return (skip > 0 && words.length > skip ? words.slice(skip).join(" ") : text.trim()) || text.trim();
};

/** "POST /api/panes/:id/answer" -> method and path. */
export const callTarget = (tool: string): { method: "POST" | "GET"; path: string } | null => {
  const m = tool.match(/^(POST|GET) (\/\S*)$/);
  return m ? { method: m[1] as "POST" | "GET", path: m[2]! } : null;
};

/** The request a Confirm runs, through routes that already exist; null when the decision cannot be carried out. */
export function execRequest(p: Proposal, text: string): Exec | null {
  const d = p.decision;
  if (!d) return null;
  switch (d.do) {
    case "forward":
      return { kind: "send", method: "POST", url: `/api/panes/${encodeURIComponent(String(d.pane))}/send`, body: { text: dropWords(text, Number(d.skip) || 0) } };
    case "start":
      return { kind: "open", method: "POST", url: "/api/projects/open", body: { name: String(d.project), agent: String(d.agent) } };
    case "show":
      return p.execPane ? { kind: "doc", method: "GET", url: `/api/panes/${encodeURIComponent(p.execPane)}/git/doc?path=${encodeURIComponent(String(d.doc))}`, pane: p.execPane, doc: String(d.doc) } : null;
    case "call": {
      const t = callTarget(String(d.tool));
      if (!t) return null;
      const args = (d.args ?? {}) as Record<string, string>;
      const path = t.path.replace(/:(\w+)/g, (_, k: string) => encodeURIComponent(args[k] ?? ""));
      const rest = Object.fromEntries(Object.entries(args).filter(([k]) => !t.path.includes(`:${k}`)));
      return { kind: "call", method: t.method, url: path, ...(Object.keys(rest).length ? { body: rest } : {}) };
    }
    default:
      return null;
  }
}

/** A proposal whose pane vanished must type nothing (UI-011): the caller passes the live pane ids it now sees. */
export function refusalFor(p: Proposal, livePaneIds: string[]): string | null {
  const d = p.decision;
  if (!d) return null;
  if (d.do === "forward" && !livePaneIds.includes(String(d.pane))) return "That pane is gone. Nothing was sent.";
  if (d.do === "show" && (!p.execPane || !livePaneIds.includes(p.execPane))) return "The project that held that doc is gone. Nothing was opened.";
  return null;
}

/** The card for a danger "confirm" call lists the exact method, route and every value (BL-015). */
export function displayArgs(p: Proposal): string[] {
  const d = p.decision;
  if (!d || d.do !== "call") return p.label ? [p.label] : [];
  const t = callTarget(String(d.tool));
  const args = Object.entries((d.args ?? {}) as Record<string, string>).map(([k, v]) => `${k}=${v}`);
  return [`${t?.method ?? "?"} ${t?.path ?? d.tool}`, ...(args.length ? [args.join(", ")] : [])];
}

export const confirmBody = (id: string, decision: Record<string, unknown> | null, edited = false): { id: string; action: Record<string, unknown> | null; edited: boolean } => ({ id, action: decision, edited });
