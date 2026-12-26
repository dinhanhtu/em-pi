// A routine's file in the text client: the YAML the phone's Edit box opens (GET /api/routine-file), read here as plain text so what a
// routine does can be checked without the phone, and changed in the person's own editor (`e`, then `w`): `em` checks the text first.

import type { Api } from "./api.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface RoutineFileState {
  routine: string;
  file: string;
  yaml: string;
  saved: string; // what the server has: `yaml` differs once the person has edited
  from: number;
  at?: number;
  create?: { project?: string }; // a new routine's draft: no file yet, `w` makes it (routine-new.ts)
}

export const routineFileEdited = (s: RoutineFileState): boolean => s.yaml !== s.saved;

/** `e`: the file in the person's editor, then the server's check of what came back. A failed check keeps the text, so `e` goes on from it. */
export async function editRoutineFile(api: Api, s: RoutineFileState, edit: (text: string) => Promise<string>): Promise<{ text: string; bad: boolean }> {
  const next = await edit(s.yaml);
  if (next === s.yaml) return { text: "No change.", bad: false };
  s.yaml = next;
  if (s.create) return { text: "Edited. w creates it, and em checks it then.", bad: false }; // there is no file for the check to look up yet
  try {
    const r = await api.post<{ summary: string }>("/api/routine-file/check", { file: s.file, yaml: next });
    return { text: `Checked: ${r.summary}. w saves it.`, bad: false };
  } catch (err) {
    return { text: `${(err as Error).message} e edits it again.`, bad: true };
  }
}

export const routineFilePath = (file: string): string => `/api/routine-file?file=${encodeURIComponent(file)}`;

/** The file a line a row, comments dimmed so the steps stand out; a tab becomes two spaces, which a terminal would stretch to eight. */
export function routineFileLines(s: RoutineFileState, w: number): string[] {
  const body = s.yaml.replace(/\r?\n$/, "").split(/\r?\n/).map((l) => l.replace(/\t/g, "  "));
  const edited = s.create ? t.orange(" · new, not created yet") : routineFileEdited(s) ? t.orange(" · edited, not saved") : "";
  const head = clip(`${t.accent(s.routine)} ${t.muted(`· ${body.length} line${body.length === 1 ? "" : "s"}`)}${edited}`, w);
  return [head, "", ...body.map((l) => clip(/^\s*#/.test(l) ? t.muted(l) : t.fg(l), w))];
}
