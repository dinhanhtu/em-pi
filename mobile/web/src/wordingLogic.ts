// The web side of the message box's wording button (see ui/WordingButton.tsx): one call, and the draft to put back on undo.

import type { Post } from "./types/post.ts";
import type { Tone, WordingIssue } from "./wordingTones.ts";

/** The draft reworded in `tone` (optionally translated to `language`); throws the server's reason for the box to show. */
export async function rewordDraft(post: Post, text: string, tone: Tone, language?: string): Promise<string> {
  const r = await post<{ text?: string }>("/api/wording", { text, tone, ...(language ? { language } : {}) });
  if (!r.text) throw new Error("The wording helper returned nothing.");
  return r.text;
}

/** What `wording --check` finds in `text`; throws the server's reason (helper down, nothing to check) for the box to show. */
export async function checkDraftText(post: Post, text: string): Promise<WordingIssue[]> {
  const r = await post<{ issues?: WordingIssue[] }>("/api/wording/check", { text });
  return r.issues ?? [];
}

/** `text` with the first occurrence of the issue's words replaced; null when they are no longer in it. */
export function applyIssue(text: string, i: WordingIssue): string | null {
  const at = text.indexOf(i.original);
  return at < 0 ? null : text.slice(0, at) + i.suggestion + text.slice(at + i.original.length);
}

/** What is still worth showing once the draft is `text`: issues whose words are still in it. */
export const stillThere = (issues: WordingIssue[], text: string): WordingIssue[] => issues.filter((i) => text.includes(i.original));

/** A rewrite is undone only while the box still holds exactly what it wrote; once the person edits, the button rewords again. */
export const canUndo = (current: string, done: { before: string; after: string } | null): boolean => done !== null && current === done.after;
