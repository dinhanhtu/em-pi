// "ask to @em-pi ..." in a message box of the text client, as the phone's box offers it (web/src/ui/AtProjects.tsx): once the text
// ends in an @, the project folders that fit what follows it are listed under the box, and Tab finishes the first. The folders come
// from GET /api/projects, read when the first @ is typed; a rex `rx:` pane's box and a tmux pane's box are alike.

import { atMatches, atPrefix, completeAt, type AtProject } from "../web/src/atProjects.ts";
import type { Api } from "./api.ts";

/** The project folders the server lists, or null when it cannot say: the @ then offers nothing and the read is tried again. */
export const loadAtProjects = (api: Api): Promise<AtProject[] | null> => api.get<{ projects: AtProject[] }>("/api/projects").then((r) => r.projects, () => null);

/** What would finish the @ that ends `text`, or [] when it does not end in one. */
export const atOffers = (text: string, projects: readonly AtProject[]): AtProject[] => {
  const prefix = atPrefix(text);
  return prefix === null ? [] : atMatches(projects, prefix);
};

/** `text` with its trailing @ finished by the first offer, or null when there is none (Tab then means what it did before). */
export function atTab(text: string, projects: readonly AtProject[]): string | null {
  const first = atOffers(text, projects)[0];
  return first ? completeAt(text, first.name) : null;
}

/** The row under the box: the offers in the order Tab takes them, none when there are none; clipped, so the row never wraps over the box. */
export const atRows = (offers: readonly AtProject[], w: number): string[] => {
  if (offers.length === 0) return [];
  const row = `Project \u203a ${offers.map((p) => `@${p.name}`).join("  ")}  \u00b7 Tab finishes the first`;
  return [[...row].slice(0, Math.max(8, w - 1)).join("")];
};
