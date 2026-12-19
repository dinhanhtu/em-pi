import { createContext, useContext, useState } from "react";
import { post } from "../api.ts";
import { stashConsoleDraft } from "../consoleDraft.ts";
import { rexPane } from "../logic.ts";
import { consoleHash, go, paneHash, terminalHash } from "../router.ts";

/** The pane whose reply is on screen: a code block in it can be sent on to that pane's Console or to a shell in its project. */
export const CodeRunTarget = createContext<{ paneId: string; project: string } | null>(null);

/**
 * Run for a code block. Nothing runs from here: the Console takes the command into its input line and a terminal shell has it
 * typed, not entered, so it is read and edited before the person presses Run or Enter. Several lines go to the Console only,
 * because a terminal would run every line but the last as it was typed.
 */
export function CodeRun({ code }: { code: string }) {
  const target = useContext(CodeRunTarget);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!target) return null;
  const oneLine = !/[\r\n]/.test(code);
  const toConsole = () => {
    stashConsoleDraft(code);
    go(consoleHash(target.paneId));
  };
  const toTerminal = async () => {
    setBusy(true);
    try {
      const r = await post<{ paneId: string }>("/api/projects/open", { name: target.project, draft: code });
      go(rexPane(r.paneId) ? paneHash(r.paneId) : terminalHash(r.paneId));
    } catch (err) {
      window.alert((err as Error).message);
      setBusy(false);
    }
  };
  if (!oneLine) return <button data-track="Run a code block in the console" onClick={toConsole}>Run</button>;
  if (!open) return <button data-track="Run a code block" aria-expanded={false} disabled={busy} onClick={() => setOpen(true)}>{busy ? "Opening\u2026" : "Run \u25be"}</button>;
  return (
    <>
      <button data-track="Run a code block in the console" onClick={toConsole}>Console</button>
      <button data-track="Run a code block in a terminal" title="A real shell with a tty, for sudo or anything that asks a question" onClick={() => void toTerminal()}>Terminal</button>
      <button aria-label="Hide the list" onClick={() => setOpen(false)}>{"\u00d7"}</button>
    </>
  );
}
