// Tab in the command box of a pane at a shell prompt finishes the line as the phone's box ghosts it (web/src/ui/ghostSources.ts
// listThenShell): first a command run from this client lately (the host's zsh may not have written it yet), then the host's own
// zsh history. A rex `rx:` block left at its shell is the usual such pane.

import { fromList } from "../web/src/ui/ghostList.ts";

/** The text Tab leaves in the box, and the note to show when nothing continued the line. */
export type Finished = { text: string; note?: string };

/**
 * `history` reads the host's newest command continuing the line: null when the read failed (the caller has said why), so no
 * note is added to that.
 */
export async function finishCommand(line: string, recent: readonly string[], history: (line: string) => Promise<string[] | null>): Promise<Finished> {
  if (!line) return { text: line };
  const mine = await fromList(recent)(line, new AbortController().signal);
  if (mine) return { text: mine };
  const hosts = await history(line);
  if (hosts === null) return { text: line };
  return hosts[0] ? { text: hosts[0] } : { text: line, note: "No earlier command continues this line." };
}
