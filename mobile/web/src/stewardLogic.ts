import { cardContext, compactedPart, paneTitle, shortModel, type QuotaTone } from "./logic.ts";
import type { Pane, Status } from "./types.ts";

/** The user's own `tiny` role: answers in about 3 s and spends none of the Anthropic quota that the agents run on. */
export const SUGGESTED_MODEL = "alibaba-token-plan/qwen3.6-flash";

export interface Part {
  text: string;
  tone: QuotaTone;
}

export interface Glance {
  model: string | null;
  context: { tokens: number; window: number | null } | null | undefined;
  git: { branch: string | null; head: string | null; changed: number; ahead: number; behind: number } | null | undefined;
  compactions?: { lastHour: number } | null;
}

/** The facts that are always on the steward's line: model, context fill, repeated compactions and the folder's git state. */
export function glanceParts(g: Glance): Part[] {
  const parts: Part[] = [];
  if (g.model) parts.push({ text: shortModel(g.model), tone: "ok" });
  const ctx = cardContext(g.context);
  if (ctx) parts.push(ctx);
  const k = compactedPart(g.compactions);
  if (k) parts.push(k);
  if (g.git) parts.push({ text: `${g.git.branch ?? g.git.head ?? "detached"}${g.git.changed ? ` \u00b1${g.git.changed}` : ""}${g.git.ahead ? ` \u2191${g.git.ahead}` : ""}`, tone: "ok" });
  return parts;
}

/** What is said aloud when a run ends and no model report is asked for: null unless the run really ended. */
export function announce(prev: Status | null, next: Status, name: string): string | null {
  if (prev !== "working" || next === "working") return null;
  return next === "attention" ? `${name} needs you.` : `${name} finished.`;
}

/** A report that needs no model: what the steward says when asked to speak before any report was written. */
export function plainReport(name: string, status: Status, parts: Part[]): string {
  const state = status === "attention" ? "needs you" : status === "working" ? "is working" : "is idle";
  const said = parts.map((p) => p.text.replace(/^context (\d+(?:\.\d)?)%$/, "context $1 percent").replace(/\u00b1(\d+)/, "$1 changed").replace(/\u2191(\d+)/, "$1 to push"));
  return [`${name} ${state}.`, ...said.map((p) => `${p}.`)].join(" ");
}

export interface Desk {
  /** Agent panes that wait on the person. */
  waiting: Pane[];
  working: number;
  idle: number;
  /** Panes whose context is getting full (amber or red on the card). */
  full: Pane[];
  /** Panes with commits not pushed yet. */
  unpushed: Pane[];
}

/** The agent panes counted for the steward desk: what needs the person, what is busy, and what is worth a look. */
export function deskGlance(panes: Pane[]): Desk {
  const agents = panes.filter((p) => p.agent !== null);
  return {
    waiting: agents.filter((p) => p.status === "attention"),
    working: agents.filter((p) => p.status === "working").length,
    idle: agents.filter((p) => p.status === "idle").length,
    full: agents.filter((p) => (cardContext(p.context)?.tone ?? "ok") !== "ok"),
    unpushed: agents.filter((p) => (p.git?.ahead ?? 0) > 0),
  };
}

/** "2 need you · 3 working · 1 idle": the counts that are not zero. */
export function deskSummary(d: Desk): string {
  const bits = [d.waiting.length && `${d.waiting.length} need${d.waiting.length === 1 ? "s" : ""} you`, d.working && `${d.working} working`, d.idle && `${d.idle} idle`].filter(Boolean);
  return bits.length ? bits.join(" \u00b7 ") : "No agent panes";
}

/** What the desk says aloud with no model: who needs you, then what is worth a look. */
export function deskPlain(d: Desk): string {
  const names = (ps: Pane[]) => ps.map(paneTitle).join(", ");
  const said = [
    d.waiting.length ? `${d.waiting.length} ${d.waiting.length === 1 ? "pane needs" : "panes need"} you: ${names(d.waiting)}.` : "Nothing needs you.",
    d.working ? `${d.working} working.` : "",
    d.full.length ? `Context is getting full in ${names(d.full)}.` : "",
    d.unpushed.length ? `Not pushed yet: ${names(d.unpushed)}.` : "",
  ];
  return said.filter(Boolean).join(" ");
}

/** The panes that wait on the person now and did not on the last look; null until there was a last look, so opening the app says nothing. */
export function newlyWaiting(before: ReadonlySet<string> | null, d: Desk): Pane[] {
  return before ? d.waiting.filter((p) => !before.has(p.paneId)) : [];
}

/** What a waiting pane is about, in one line: what the agent last said, else the question on its screen, else its last line. */
export function needLine(p: Pane): string {
  if (p.lastReply) return p.lastReply;
  const lines = p.preview.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.findLast((l) => l.endsWith("?")) ?? lines.at(-1) ?? "";
}

/** One key per proposal card; the prefix keeps a pane id and a project name from ever colliding. */
export const sendKey = (paneId: string): string => `send:${paneId}`;
export const openKey = (name: string): string => `open:${name}`;

/** The cards still on screen: Dismiss all earns its place only when there is more than one to clear. */
export function cardsLeft(sends: { paneId: string }[], opens: string[], gone: ReadonlySet<string>): string[] {
  return [...sends.map((s) => sendKey(s.paneId)), ...opens.map(openKey)].filter((k) => !gone.has(k));
}
