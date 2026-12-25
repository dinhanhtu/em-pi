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

export type SnippetStep = "choosing" | "cancel" | { send: string } | { edit: string } | { drop: Snippet } | { add: true } | { fix: Snippet } | { shift: Snippet; by: -1 | 1 | "top" };

/** One key at the picker: arrows or Tab move (wrapping), Enter sends the one shown, `i` puts it in the message box to change first, `m` rewrites the saved text itself, `n` adds a new one, `x` asks to delete the one shown, `K`/`J` move it one place up or down and `T` to the top. */
export function snippetKey(b: SnippetBox, k: string): SnippetStep {
  if (k === "esc") return "cancel";
  if (k === "enter") return { send: b.list[b.sel]!.text };
  if (k === "i") return { edit: b.list[b.sel]!.text };
  if (k === "m") return { fix: b.list[b.sel]! };
  if (k === "x") return { drop: b.list[b.sel]! };
  if (k === "n") return { add: true };
  if (k === "K" || k === "J" || k === "T") return { shift: b.list[b.sel]!, by: k === "K" ? -1 : k === "J" ? 1 : "top" };
  const n = b.list.length;
  if (k === "down" || k === "right" || k === "tab" || k === "j") b.sel = (b.sel + 1) % n;
  else if (k === "up" || k === "left" || k === "shift-tab" || k === "k") b.sel = (b.sel + n - 1) % n;
  return "choosing";
}

/** One row: a message may run over several lines, so its breaks show as ⏎ rather than splitting the row. */
export function snippetPrompt(b: SnippetBox): string {
  return `Saved (${b.sel + 1}/${b.list.length}) \u203a ${b.list[b.sel]!.text.replace(/\n/g, " \u23ce ")}`;
}

export const snippetHint = "↑↓ choose · Enter send · i edit first · m change it · n add · x remove · K/J move · T top · Esc cancel";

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

/** The message being typed; `project` is the pane's folder name, "" to keep it for every project. With `id` it is an edit: the shown text rewritten, its project kept as saved. */
export interface SnippetNew {
  text: string;
  project: string;
  id?: string;
}

/** One line at the picker's `n`, or at `;` with nothing saved: the phone's add, kept for this pane's project. */
export type SnippetNewStep = "typing" | "cancel" | { save: SnippetNew };

/** One key at the new-message prompt: edits what is typed, or finishes it; empty text saves nothing. */
export function snipNewKey(b: SnippetNew, k: string): SnippetNewStep {
  if (k === "esc") return "cancel";
  if (k === "enter") return b.text.trim() === "" ? "cancel" : { save: { ...b, text: b.text.trim() } };
  if (k === "backspace") b.text = [...b.text].slice(0, -1).join("");
  else if ([...k].length === 1) b.text += k;
  return "typing";
}

/** The line under the pane while the message is typed. */
export function snipNewPrompt(b: SnippetNew): string {
  return `${b.id ? "Change saved message" : "New saved message"}${b.project ? ` for ${b.project}` : ""} \u203a ${b.text}`;
}

export const snipNewHint = "Enter save · Esc back";

/** Moves one on the phone's list (a place up or down, or to the top); the route answers with the list as it now stands. */
export async function shiftSaved(api: Api, id: string, by: -1 | 1 | "top"): Promise<{ list: Snippet[]; id: string }> {
  const r = await api.post<{ snippets: Snippet[] }>("/api/snippets/move", { id, by });
  return { list: r.snippets, id };
}

/** Adds one to the phone's list on the server and reads the list as it now stands, with the new message's id. */
export async function addSaved(api: Api, box: SnippetNew): Promise<{ list: Snippet[]; id: string }> {
  const r = await api.post<{ snippet: Snippet }>("/api/snippets", box.project ? { text: box.text, project: box.project } : { text: box.text });
  return { list: await loadSnippets(api), id: r.snippet.id };
}
/** Rewrites one message's text on the phone's list (its project stays) and reads the list as it now stands, with its id. */
export async function changeSaved(api: Api, id: string, text: string): Promise<{ list: Snippet[]; id: string }> {
  await api.put<{ snippet: Snippet }>(`/api/snippets/${encodeURIComponent(id)}`, { text });
  return { list: await loadSnippets(api), id };
}
