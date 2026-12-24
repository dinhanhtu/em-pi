// Saved messages in the text client: the phone's "Saved" list above the composer, as a `;` picker in an open pane.
// The list lives on the server (/api/snippets), so the ones made on the phone are the ones shown here.

import type { Snippet } from "../web/src/types.ts";
import type { Api } from "./api.ts";

export interface SnippetBox {
  list: Snippet[];
  sel: number;
}

/** The messages kept for every project plus those kept for this pane's, in the server's order as the phone shows them; null when none. */
export function startSnippets(all: Snippet[], project: string): SnippetBox | null {
  const list = all.filter((s) => !s.project || s.project === project);
  return list.length ? { list, sel: 0 } : null;
}

export type SnippetStep = "choosing" | "cancel" | { send: string } | { edit: string } | { drop: Snippet };

/** One key at the picker: arrows or Tab move (wrapping), Enter sends the one shown, `i` puts it in the message box to change first, `x` asks to delete the one shown. */
export function snippetKey(b: SnippetBox, k: string): SnippetStep {
  if (k === "esc") return "cancel";
  if (k === "enter") return { send: b.list[b.sel]!.text };
  if (k === "i") return { edit: b.list[b.sel]!.text };
  if (k === "x") return { drop: b.list[b.sel]! };
  const n = b.list.length;
  if (k === "down" || k === "right" || k === "tab" || k === "j") b.sel = (b.sel + 1) % n;
  else if (k === "up" || k === "left" || k === "shift-tab" || k === "k") b.sel = (b.sel + n - 1) % n;
  return "choosing";
}

/** One row: a message may run over several lines, so its breaks show as ⏎ rather than splitting the row. */
export function snippetPrompt(b: SnippetBox): string {
  return `Saved (${b.sel + 1}/${b.list.length}) \u203a ${b.list[b.sel]!.text.replace(/\n/g, " \u23ce ")}`;
}

export const snippetHint = "↑↓ choose · Enter send · i edit first · x remove · Esc cancel";

export async function loadSnippets(api: Api): Promise<Snippet[]> {
  return (await api.get<{ snippets: Snippet[] }>("/api/snippets")).snippets;
}

/** The question before one goes, its text on one line as the row shows it; a long message is named by its start. */
export function dropAsk(s: Snippet): string {
  const one = s.text.replace(/\n/g, " \u23ce ");
  const cut = one.length > 56 ? one.slice(0, 55).trimEnd() + "\u2026" : one;
  return `Delete the saved message "${cut}"? (y/n)`;
}

/** Removes one from the phone's list on the server and reads the list as it now stands. */
export async function dropSaved(api: Api, id: string): Promise<Snippet[]> {
  await api.del(`/api/snippets/${encodeURIComponent(id)}`);
  return loadSnippets(api);
}
