import { useMemo } from "react";
import { useDraft } from "../hooks.ts";
import { GhostTextarea } from "./GhostTextarea.tsx";
import { commitSubjects } from "./ghostSources.ts";

/** The message for what is staged. Kept as a draft on this device until the commit goes through, so switching to History/Docs or filtering never loses it. */
export function GitCommit({ staged, busy, draftKey, paneId, onCommit }: { staged: number; busy: boolean; draftKey?: string; paneId: string; onCommit: (message: string) => Promise<boolean> }) {
  const [message, setMessage] = useDraft(draftKey);
  const subjects = useMemo(() => commitSubjects(paneId), [paneId]); // the repo's own style is the best suggestion for its next message
  const ready = staged > 0 && message.trim().length > 0;
  return (
    <form
      className="git-commit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (ready && (await onCommit(message.trim()))) setMessage("");
      }}
    >
      <GhostTextarea source={subjects} value={message} onValue={setMessage} rows={3} placeholder="Commit message" aria-label="Commit message" spellCheck />
      <button type="submit" className="primary" data-track="Commit" disabled={busy || !ready}>{busy ? "Working…" : `Commit ${staged} ${staged === 1 ? "file" : "files"}`}</button>
    </form>
  );
}
