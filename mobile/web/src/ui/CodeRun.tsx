import { createContext, useContext } from "react";
import { stashConsoleDraft } from "../consoleDraft.ts";
import { consoleHash, go } from "../router.ts";

/** The pane whose reply is on screen: a code block in it can be sent on to that pane's Console. */
export const CodeRunTarget = createContext<{ paneId: string } | null>(null);

/**
 * Run for a code block. Nothing runs from here: the Console opens in the mode the person last used (log or Terminal) with the
 * command in its input line, to read and edit before pressing Run or Send.
 */
export function CodeRun({ code }: { code: string }) {
  const target = useContext(CodeRunTarget);
  if (!target) return null;
  return <button data-track="Run a code block" onClick={() => { stashConsoleDraft(code); go(consoleHash(target.paneId)); }}>Run</button>;
}
