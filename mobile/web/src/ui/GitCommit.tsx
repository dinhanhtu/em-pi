import { useDraft } from "../hooks.ts";

/** The message for what is staged. Kept as a draft on this device until the commit goes through, so switching to History/Docs or filtering never loses it. */
export function GitCommit({ staged, busy, draftKey, onCommit }: { staged: number; busy: boolean; draftKey?: string; onCommit: (message: string) => Promise<boolean> }) {
  const [message, setMessage] = useDraft(draftKey);
  const ready = staged > 0 && message.trim().length > 0;
  return (
    <form
      className="git-commit"
      onSubmit={async (e) => {
        e.preventDefault();
        if (ready && (await onCommit(message.trim()))) setMessage("");
      }}
    >
      <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Commit message" aria-label="Commit message" spellCheck />
      <button type="submit" className="primary" data-track="Commit" disabled={busy || !ready}>{busy ? "Working…" : `Commit ${staged} ${staged === 1 ? "file" : "files"}`}</button>
    </form>
  );
}
