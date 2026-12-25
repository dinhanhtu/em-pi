// `y` in a transcript: the whole conversation as Markdown on the clipboard, as the phone's "Copy all" does (ui/CopyAll.tsx).
// The server renders it from the session id, so it reads the same for a tmux pane and a rex `rx:` pane.

import type { Api } from "./api.ts";

interface Exported {
  text: string;
  messages: number;
  complete: boolean;
}

/** The text to copy and the note to show, or the server's reason it could not be exported. */
export async function exportSession(api: Api, id: string): Promise<{ text: string; note: string } | { error: string }> {
  const r = await api.get<Exported>(`/api/sessions/${encodeURIComponent(id)}?export=md`).catch((err: Error) => err);
  if (r instanceof Error) return { error: r.message };
  const n = r.messages;
  return { text: r.text, note: `Copied ${n} message${n === 1 ? "" : "s"}${r.complete ? "" : " (the newest part: the phone's Download has more)"}.` };
}
