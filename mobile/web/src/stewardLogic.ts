import { cardContext, shortModel, type QuotaTone } from "./logic.ts";
import type { Status } from "./types.ts";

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
}

/** The facts that are always on the steward's line: model, context fill and the folder's git state. */
export function glanceParts(g: Glance): Part[] {
  const parts: Part[] = [];
  if (g.model) parts.push({ text: shortModel(g.model), tone: "ok" });
  const ctx = cardContext(g.context);
  if (ctx) parts.push(ctx);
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
