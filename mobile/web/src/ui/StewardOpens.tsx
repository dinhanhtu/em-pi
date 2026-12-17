import { useState } from "react";
import { get, post } from "../api.ts";
import { mayStillRun, openBlipNote, openFailNote, openRan } from "../logic.ts";
import { go, paneHash } from "../router.ts";
import type { Project } from "../types.ts";

/** Projects the question named that have no agent open, one card each: omp is started there only when Open is tapped, as in the project list. */
export function StewardOpens({ names }: { names: string[] }) {
  const [done, setDone] = useState<Record<string, string>>({}); // the reason an open did not land, or "dismissed"
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (name: string) => {
    setBusy(name);
    setDone((d) => ({ ...d, [name]: "" }));
    try {
      const r = await post<{ paneId: string }>("/api/projects/open", { name, agent: "omp" });
      go(paneHash(r.paneId));
    } catch (err) {
      // The reply may have been lost after the window opened: check the live count before saying it failed, or a retry opens a second one.
      const note = mayStillRun(err)
        ? openBlipNote(await openRan(name, 0, () => get<{ projects: Project[] }>("/api/projects"), (ms) => new Promise<void>((r) => setTimeout(r, ms))))
        : openFailNote((err as Error).message);
      setDone((d) => ({ ...d, [name]: note }));
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      {names.map((name) => {
        if (done[name] === "dismissed") return null;
        return (
          <div key={name} className="desk-send" role="group" aria-label={`Open ${name}`}>
            <strong>No agent is open in {name}</strong>
            <span>Open it and start omp there.</span>
            {done[name] && <small className="bad" role="alert">{done[name]}</small>}
            <div className="actions">
              <button className="primary" data-track="Steward open project" disabled={busy !== null} onClick={() => void open(name)}>{busy === name ? "Opening…" : `Open ${name}`}</button>
              <button onClick={() => setDone((d) => ({ ...d, [name]: "dismissed" }))}>Dismiss</button>
            </div>
          </div>
        );
      })}
    </>
  );
}
