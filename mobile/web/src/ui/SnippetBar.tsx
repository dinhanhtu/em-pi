import { useCallback, useEffect, useState, type ReactNode } from "react";
import { del, get, post, put } from "../api.ts";
import type { Snippet } from "../types.ts";
import { SnippetsPanel } from "./SnippetsPanel.tsx";

const SEND_KEY = "em-pi-snippet-send";
const sendOnTap = (): boolean => {
  try {
    return localStorage.getItem(SEND_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Saved messages as chips above the composer. A tap puts the text in the message box (so a stray tap sends nothing),
 * or sends it at once when "Send on tap" is on for this device. The last chip opens the editor.
 * A message kept for one project shows only in that project's panes. `lead` goes first in the same row.
 * With `host` the chips are not given a row here: they are handed to it, so the quick keys can carry them in their own row.
 */
export function SnippetBar({ onUse, onSend, project, recent = [], lead, host }: { onUse: (text: string) => void; onSend: (text: string) => Promise<unknown>; project?: string; recent?: string[]; lead?: ReactNode; host?: (chips: ReactNode) => ReactNode }) {
  const [list, setList] = useState<Snippet[] | null>(null);
  const [managing, setManaging] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const [direct, setDirect] = useState(sendOnTap);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setList((await get<{ snippets: Snippet[] }>("/api/snippets")).snippets);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => void reload(), [reload]);

  const use = async (s: Snippet) => {
    if (!direct) return onUse(s.text);
    try {
      await onSend(s.text);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  const toggleDirect = (on: boolean) => {
    setDirect(on);
    try {
      localStorage.setItem(SEND_KEY, on ? "1" : "0");
    } catch {}
  };
  const change = async (run: () => Promise<unknown>) => {
    setError(null);
    try {
      await run();
    } catch (err) {
      setError((err as Error).message);
      throw err;
    } finally {
      await reload();
    }
  };

  const chips = (
    <span className="keys-group" role="group" aria-label="Saved messages">
      {recent.length > 0 && <button className="chip-btn snippet-edit" aria-pressed={showRecent} aria-label="Messages sent lately" onClick={() => setShowRecent(!showRecent)}>{"\u21ba"} Recent</button>}
      {list?.filter((s) => !s.project || s.project === project).map((s) => (
        <button key={s.id} className="chip-btn" data-track="Saved message" title={s.text} onClick={() => void use(s)}>{s.text}</button>
      ))}
      <button className="chip-btn snippet-edit" aria-label="Add or edit saved messages" onClick={() => setManaging(true)}>{list?.length ? "Edit" : "+ Add"}</button>
    </span>
  );

  return (
    <>
      {host ? host(chips) : <div className="snippets" role="toolbar" aria-label="Saved messages">{lead}{chips}</div>}
      {showRecent && (
        <div className="recent-list" role="list" aria-label="Messages sent lately">
          {recent.slice(0, 8).map((t) => (
            <button key={t} role="listitem" className="chip-btn" data-track="Recent message" onClick={() => { onUse(t); setShowRecent(false); }}>{t}</button>
          ))}
        </div>
      )}
      {error && !managing && <div className="error" role="alert">{error}</div>}
      {managing && (
        <SnippetsPanel
          list={list ?? []}
          project={project}
          direct={direct}
          error={error}
          onDirect={toggleDirect}
          onAdd={(text, scoped) => change(() => post("/api/snippets", { text, project: scoped ? project : null }))}
          onEdit={(id, text, scoped) => change(() => put(`/api/snippets/${id}`, scoped === undefined ? { text } : { text, project: scoped ? project : null }))}
          onMove={(id, by) => change(() => post("/api/snippets/move", { id, by }))}
          onRemove={(id) => change(() => del(`/api/snippets/${id}`))}
          onClose={() => setManaging(false)}
        />
      )}
    </>
  );
}
