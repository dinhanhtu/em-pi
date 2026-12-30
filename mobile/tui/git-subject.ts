// Tab in the commit message finishes the line with the newest commit subject of the pane's repository that continues it, as the phone's
// commit box ghosts it (web/src/ui/ghostSources.ts commitSubjects): the repo's own style is the best suggestion. The route answers for a
// rex `rx:` pane as for a tmux one, and nothing outside a repository.

/** The route that names the newest subject continuing `line`. */
export const subjectPath = (id: string, line: string): string =>
  `/api/panes/${encodeURIComponent(id)}/git/subjects?prefix=${encodeURIComponent(line)}&limit=1`;

/** The message after Tab: the subject the route named, or the line as it was with the note to show. */
export function finishSubject(line: string, r: { subjects: string[] }): { text: string; note?: string } {
  const hit = r.subjects[0];
  return hit ? { text: hit } : { text: line, note: "No earlier commit subject continues this line." };
}
