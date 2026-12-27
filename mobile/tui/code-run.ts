// `r` in a transcript: a code block of an agent's reply goes into the Console's input line to read and edit before Enter runs it,
// as the phone's Run under a code block does (ui/CodeRun.tsx). The server reads the transcript of a tmux and a rex `rx:` pane alike.

import { codeToCopy } from "../web/src/codeCopy.ts";
import { fenceLang } from "../web/src/logic.ts";
import type { Entry } from "../web/src/types.ts";

/** The closed code fences of the assistant's replies, newest first; the phone splits on ``` the same way, and an open fence is still streaming. */
export function codeBlocks(entries: Entry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    if (e.kind !== "assistant") continue;
    const parts = e.text.split("```");
    for (let i = 1; i + 1 < parts.length; i += 2) {
      const code = codeToCopy(fenceLang(parts[i]!).code);
      if (code) out.push(code);
    }
  }
  return out.reverse();
}

/** The block `at` steps from the newest (wrapping round), and the step after it, so pressing `r` again takes the next older one. */
export function blockAt(entries: Entry[], at: number): { code: string; next: number; n: number; of: number } | null {
  const all = codeBlocks(entries);
  if (all.length === 0) return null;
  const i = at % all.length;
  return { code: all[i]!, next: i + 1, n: i + 1, of: all.length };
}
