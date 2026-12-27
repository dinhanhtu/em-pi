import { afterSendHash, paneNeighbour } from "../web/src/logic.ts";

/** What an open pane does once a message went through or a prompt was answered: the phone's *Back after send* and *Next after send*. */
export type AfterSend = "stay" | "back" | "next";

const ORDER: AfterSend[] = ["stay", "back", "next"];

export const cycleAfterSend = (a: AfterSend): AfterSend => ORDER[(ORDER.indexOf(a) + 1) % ORDER.length]!;

export const afterSendNote = (a: AfterSend): string =>
  a === "stay" ? "After a send the pane stays open." : a === "back" ? "After a send the Panes list opens." : "After a send the next pane opens (the list after the last).";

/**
 * Where to go after a send: nothing, the list, or the id of the pane after this one in the listed order. The phone's own rule
 * (afterSendHash) decides, so the two clients cannot drift; the walk does not wrap, as the phone's does not, so the last pane
 * returns to the list instead of jumping to the first.
 */
export function afterSendTarget(a: AfterSend, listedIds: string[], fromId: string): "list" | { pane: string } | null {
  const next = paneNeighbour(listedIds, fromId, 1);
  const hash = afterSendHash(a !== "stay", a === "next", next);
  if (hash === null) return null;
  return next && a === "next" ? { pane: next } : "list";
}

/** Added to the finished pane hint, not written into it, so the hint's own text stays one place; only the idle hint has "b git", so a typing or picker hint is left alone. */
export const afterSendHint = (hint: string, a: AfterSend): string => hint.replace(" · b git", ` · B after send: ${a} · b git`);
