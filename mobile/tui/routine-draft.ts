// `d` in a routine's file: the change said in plain words, written into the text by the same omp the phone's "Write it for me" asks
// (POST /api/routines/draft, polled: a draft takes about a minute). The words are typed in the person's own editor, so a long
// request has the editing a terminal box lacks. Nothing is saved: the text comes back as an edit, to read, change with `e`, and keep with `w`.

import type { Api } from "./api.ts";
import type { RoutineFileState } from "./routine-file.ts";

export interface Draft {
  state: "working" | "done" | "failed";
  yaml?: string;
  summary?: string;
  problem?: string;
  error?: string;
}

const NOTE = "# Say what the routine should change, in your own words; save and quit to send it. Lines starting with # are dropped.\n\n";

/** The words the person left in the scratch file, minus the note above them. */
export const wordsOf = (text: string): string => text.split(/\r?\n/).filter((l) => !l.startsWith("#")).join("\n").trim();

/** Sends the words to the draft route and waits for omp to finish: the draft, or why there is none. */
export async function askDraft(api: Api, body: object, say: (text: string) => void, waitMs = 2000): Promise<Draft> {
  say("Writing it… (about a minute)");
  const { id } = await api.post<{ id: string }>("/api/routines/draft", body);
  for (;;) {
    await new Promise((r) => setTimeout(r, waitMs));
    const d = await api.get<Draft>(`/api/routines/draft/${id}`);
    if (d.state === "working") continue;
    if (d.state === "failed" || !d.yaml) return { ...d, error: d.error ?? "No answer." };
    return d;
  }
}

export async function draftRoutineChange(
  api: Api,
  s: RoutineFileState,
  edit: (text: string) => Promise<string>,
  say: (text: string) => void,
  waitMs = 2000,
): Promise<{ text: string; bad: boolean }> {
  const words = wordsOf(await edit(NOTE));
  if (!words) return { text: "No words, nothing asked.", bad: false };
  const d = await askDraft(api, { instruction: words, yaml: s.yaml, name: s.routine }, say, waitMs);
  if (d.error !== undefined || !d.yaml) return { text: d.error ?? "No answer.", bad: true };
  s.yaml = d.yaml;
  if (d.problem) return { text: `Written, but em does not accept it yet: ${d.problem} e fixes it.`, bad: true };
  return { text: `Written: ${d.summary}. Read it, then w saves.`, bad: false };
}
