import { useEffect, useState } from "react";
import { del, get, post, put } from "../api.ts";
import { RoutineForm } from "./RoutineForm.tsx";

const EXAMPLES: [id: string, label: string][] = [["task-board", "Task board loop"], ["jira-triage", "Jira triage"]];

/** The text of one routine file. Saving asks `em` to read it first; a refusal is shown here and nothing changes. */
export function RoutineEditor({ file, onClose, onSaved }: { file: string; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  // Removing a routine takes it off its schedule: the first tap asks, a second within 4 s does it.
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => setAsking(false), 4_000);
    return () => clearTimeout(t);
  }, [asking]);

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await del(`/api/routine-file?file=${encodeURIComponent(file)}`);
      onSaved();
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      setAsking(false);
    }
  };

  useEffect(() => {
    get<{ yaml: string }>(`/api/routine-file?file=${encodeURIComponent(file)}`).then((r) => (setText(r.yaml), setSaved(r.yaml)), (err: Error) => setError(err.message));
  }, [file]);

  const check = async () => {
    if (text === null) return;
    setBusy(true);
    setError(null);
    setSummary(null);
    try {
      setSummary((await post<{ summary: string }>("/api/routine-file/check", { file, yaml: text })).summary);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (text === null) return;
    setBusy(true);
    setError(null);
    setSummary(null);
    try {
      await put("/api/routine-file", { file, yaml: text });
      setSaved(text);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="routine-editor">
      {text === null && !error && <div className="notice">Loading…</div>}
      {text !== null && <RoutineForm text={text} onText={(t) => (setText(t), setSummary(null))} />}
      {text !== null && (
        <textarea
          aria-label="Routine file"
          className="routine-text"
          value={text}
          rows={16}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          onChange={(e) => (setText(e.target.value), setSummary(null))}
        />
      )}
      {error && <div className="error" role="alert">{error}</div>}
      {summary && <div className="notice" role="status">{summary}</div>}
      <div className="actions">
        <button disabled={busy || text === null} onClick={() => void check()} style={{ minHeight: 44 }}>Check</button>
        <button className="primary" disabled={busy || text === null || text === saved} onClick={() => void save()} style={{ minHeight: 44 }}>{busy ? "Checking…" : text === saved && text !== null ? "Saved" : "Save"}</button>
        <button disabled={busy} onClick={onClose} style={{ minHeight: 44 }}>Close</button>
        <button disabled={busy} aria-pressed={asking} onClick={() => (asking ? void remove() : setAsking(true))} style={{ minHeight: 44 }}>{asking ? "Remove it?" : "Remove"}</button>
      </div>
    </div>
  );
}

/** Starts a routine from one of `em`'s examples under a name, then opens it to edit. */
export function NewRoutine({ onCreated }: { onCreated: (file: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [example, setExample] = useState(EXAMPLES[0]![0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ file: string }>("/api/routines/new", { name: name.trim(), example });
      setOpen(false);
      setName("");
      onCreated(r.file);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <div className="actions"><button onClick={() => setOpen(true)} style={{ minHeight: 44 }}>New routine</button></div>;
  return (
    <div className="card">
      <input aria-label="Routine name" placeholder="Name, e.g. nightly" value={name} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />
      <select aria-label="Start from" value={example} onChange={(e) => setExample(e.target.value)}>
        {EXAMPLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions">
        <button className="primary" disabled={busy || !name.trim()} onClick={() => void create()} style={{ minHeight: 44 }}>Create</button>
        <button disabled={busy} onClick={() => setOpen(false)} style={{ minHeight: 44 }}>Cancel</button>
      </div>
    </div>
  );
}
