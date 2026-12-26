// `n` on Inbox: a new routine written from words, as the phone's "New routine" does. One scratch file in the person's editor holds
// the name, optionally the project folder, and what the routine should do; omp writes the draft (POST /api/routines/draft), which
// opens in the routine file view as a draft. Nothing exists until `w` there creates it (POST /api/routines/new).

import { routineSlug } from "../web/src/routineLogic.ts";
import type { Api } from "./api.ts";
import { askDraft } from "./routine-draft.ts";
import type { RoutineFileState } from "./routine-file.ts";

const NOTE = `# name: the routine's name (letters, digits, - and _).
# project: a full folder path to keep it in that project; leave it empty for a routine of your own.
# Below them, say what the routine should do, in your own words; save and quit to send it. Lines starting with # are dropped.

name:
project:

`;

/** What the scratch file holds: the name typed (as the phone slugs it), the project folder if any, and the words. */
export function parseNewRoutine(text: string): { name: string; project: string | null; words: string } {
  let name = "";
  let project = "";
  const rest: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const field = /^(name|project):(.*)$/.exec(line);
    if (line.startsWith("#")) continue;
    if (field?.[1] === "name") name = field[2]!;
    else if (field?.[1] === "project") project = field[2]!.trim();
    else rest.push(line);
  }
  return { name: routineSlug(name), project: project || null, words: rest.join("\n").trim() };
}

/** The draft as an unsaved new file, or why there is none. */
export async function draftNewRoutine(
  api: Api,
  edit: (text: string) => Promise<string>,
  say: (text: string) => void,
  waitMs = 2000,
): Promise<{ state: RoutineFileState; text: string; bad: boolean } | { text: string; bad: boolean }> {
  const { name, project, words } = parseNewRoutine(await edit(NOTE));
  if (!words && !name) return { text: "Nothing written, nothing asked.", bad: false };
  if (!name) return { text: "A routine needs a name: name: letters, digits, - and _.", bad: true };
  if (!words) return { text: "Say what the routine should do, below the name.", bad: true };
  const d = await askDraft(api, { instruction: words, name, ...(project ? { project } : {}) }, say, waitMs);
  if (d.error !== undefined || !d.yaml) return { text: d.error ?? "No answer.", bad: true };
  const state: RoutineFileState = { routine: name, file: "", yaml: d.yaml, saved: "", from: 0, create: project ? { project } : {} };
  if (d.problem) return { state, text: `Written, but em does not accept it yet: ${d.problem} e fixes it.`, bad: true };
  return { state, text: `Written: ${d.summary}. Read it, then w creates ${name}.`, bad: false };
}

/** `w` on a draft: the server checks the text and writes the file; the view is then that routine's file, saved. */
export async function createRoutineFile(api: Api, s: RoutineFileState): Promise<{ text: string; bad: boolean }> {
  const project = s.create?.project;
  const r = await api.post<{ file: string }>("/api/routines/new", { name: s.routine, yaml: s.yaml, ...(project ? { project } : {}) });
  s.file = r.file;
  s.saved = s.yaml;
  delete s.create;
  return { text: `Created ${s.routine}. It shows in the routines once em lists it.`, bad: false };
}
