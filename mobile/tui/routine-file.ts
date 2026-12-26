// A routine's file in the text client: the YAML the phone's Edit box opens (GET /api/routine-file), read here as plain text so what a
// routine does can be checked without the phone. Changing it stays on the phone, where `em` checks a save before it is kept.

import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface RoutineFileState {
  routine: string;
  yaml: string;
  from: number;
  at?: number;
}

export const routineFilePath = (file: string): string => `/api/routine-file?file=${encodeURIComponent(file)}`;

/** The file a line a row, comments dimmed so the steps stand out; a tab becomes two spaces, which a terminal would stretch to eight. */
export function routineFileLines(s: RoutineFileState, w: number): string[] {
  const body = s.yaml.replace(/\r?\n$/, "").split(/\r?\n/).map((l) => l.replace(/\t/g, "  "));
  const head = clip(`${t.accent(s.routine)} ${t.muted(`· ${body.length} line${body.length === 1 ? "" : "s"}`)}`, w);
  return [head, "", ...body.map((l) => clip(/^\s*#/.test(l) ? t.muted(l) : t.fg(l), w))];
}
