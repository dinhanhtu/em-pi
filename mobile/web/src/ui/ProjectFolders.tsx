import { useCallback, useEffect, useState } from "react";
import { del, get, post } from "../api.ts";
import { projectName } from "../routineLogic.ts";

export interface Choices {
  /** The folder `em` runs in: its routines are always read, so it is not on the list and cannot be taken off. */
  current: string | null;
  projects: string[];
  candidates: string[];
}

/** The project folders `em` reads routines from, and the folders of open terminals that could be added. */
export function useProjectChoices(): { choices: Choices; reload: () => void } {
  const [choices, setChoices] = useState<Choices>({ current: null, projects: [], candidates: [] });
  const reload = useCallback(() => {
    get<Choices>("/api/routines/projects").then(setChoices).catch(() => {
      // reading the list needs the write token; without it there is nothing to offer
    });
  }, []);
  useEffect(reload, [reload]);
  return { choices, reload };
}

/** Add or drop a project folder: its `.em/routines` files then show up here and are run by the timer. */
export function ProjectFolders({ choices, onChanged }: { choices: Choices; onChanged: () => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = async (run: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      setTyped("");
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const add = (folder: string) => change(() => post("/api/routines/projects", { folder }));

  return (
    <details className="run-steps">
      <summary data-track="Project folders">Project folders ({choices.projects.length + (choices.current ? 1 : 0)})</summary>
      <div className="sub">A routine in a folder's <code>.em/routines</code> runs its commands there. Add the folder to see its routines here.</div>
      {choices.current && <div className="sub"><b>{projectName(choices.current)}</b> · {choices.current} · always read (the folder em runs in)</div>}
      {choices.projects.map((p) => (
        <div key={p} className="actions">
          <span className="sub"><b>{projectName(p)}</b> · {p}</span>
          <button disabled={busy} onClick={() => void change(() => del(`/api/routines/projects?folder=${encodeURIComponent(p)}`))} style={{ minHeight: 44 }}>Stop reading</button>
        </div>
      ))}
      {choices.candidates.map((p) => (
        <div key={p} className="actions">
          <span className="sub">Open in a terminal: {p}</span>
          <button disabled={busy} onClick={() => void add(p)} style={{ minHeight: 44 }}>Add {projectName(p)}</button>
        </div>
      ))}
      <div className="actions">
        <input aria-label="Project folder" placeholder="/home/you/code/shop" value={typed} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} />
        <button disabled={busy || !typed.trim().startsWith("/")} onClick={() => void add(typed.trim())} style={{ minHeight: 44 }}>Add folder</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
    </details>
  );
}
