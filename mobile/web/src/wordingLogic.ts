// The web side of the message box's wording button (see ui/WordingButton.tsx): one call, and the draft to put back on undo.

import { post } from "./api.ts";

/** The draft reworded; throws the server's reason (helper down, nothing to reword) for the box to show. */
export async function rewordDraft(text: string): Promise<string> {
  const r = await post<{ text?: string }>("/api/wording", { text });
  if (!r.text) throw new Error("The wording helper returned nothing.");
  return r.text;
}

/** A rewrite is undone only while the box still holds exactly what it wrote; once the person edits, the button rewords again. */
export const canUndo = (current: string, done: { before: string; after: string } | null): boolean => done !== null && current === done.after;
