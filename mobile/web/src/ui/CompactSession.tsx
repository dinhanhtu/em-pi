import { useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { whenIdle } from "../idleRetry.ts";
import { go, paneHash } from "../router.ts";
import { useAsk } from "./AskBox.tsx";

/** For a session whose context is filling up: continues it in a pane, then has it summarise itself (`/compact`) once it is idle, and opens the pane. */
export function CompactSession({ id, onError }: { id: string; onError: (message: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  const { ask, node } = useAsk();
  useEffect(() => () => void (stop.current = true), []);
  const press = async () => {
    if (!(await ask("Compact this session's context? It is continued in a new pane with full permissions, then summarises the conversation to free space.", "compact this session"))) return;
    setBusy(true);
    onError(null);
    try {
      const r = await post<{ paneId: string }>(`/api/sessions/${encodeURIComponent(id)}/resume`, {});
      await whenIdle(() => post(`/api/panes/${encodeURIComponent(r.paneId)}/compact`), { stopped: () => stop.current, onWaiting: () => {}, ms: 2000, tries: 30 });
      if (!stop.current) go(paneHash(r.paneId));
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button className="chip-btn warn" disabled={busy} onClick={() => void press()} title="Resumes the session in a pane and types /compact into it.">
        {busy ? "Compacting…" : "Compact"}
      </button>
      {node}
    </>
  );
}
