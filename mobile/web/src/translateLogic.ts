// The web side of the VI button: the call that translates one piece of text (see useVi.ts for the toggle).

import type { Post } from "./types/post.ts";

/** One message in Vietnamese, or null when the helper is down — the caller keeps the English words. */
export async function translateText(post: Post, text: string, project: string): Promise<string | null> {
  if (!text.trim()) return null;
  try {
    return (await post<{ vi?: string }>("/api/translate", { text, project })).vi ?? null;
  } catch {
    return null;
  }
}
