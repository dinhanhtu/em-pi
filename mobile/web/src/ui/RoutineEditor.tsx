import { useEffect, useState } from "react";
import { del, get, post, put } from "../api.ts";
import { routineSlug } from "../routineLogic.ts";
import { AskAgent } from "./AskAgent.tsx";
import { RoutineForm } from "./RoutineForm.tsx";

const EXAMPLES: [id: string, label: string][] = [["task-board", "Task board loop"], ["jira-triage", "Jira triage"]];

/** The text of one routine file. Saving asks `em` to read it first; a refusal is shown here and nothing changes. */
export function RoutineEditor({ file, hint, onClose, onSaved }: { file: string; hint?: string; onClose: () => void; onSaved: () => void }) {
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
      {text !== null && <AskAgent current={text} initial={hint} label="Change it in your own words" placeholder="e.g. also run on Fridays, and ask me before it deploys" onYaml={(t) => (setText(t), setSummary(null))} />}
      {text !== null && <RoutineForm text={text} onText={(t) => (setText(t), setSummary(null))} />}
      {text !== null && (
        <details className="routine-raw">
          <summary>The file text (for editing by hand)</summary>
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
        </details>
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

/** Starts a routine: described in words (an agent writes it, a person reads it, then Create), or copied from one of `em`'s examples. */
export function NewRoutine({ onCreated }: { onCreated: (file: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [example, setExample] = useState(EXAMPLES[0]![0]);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slug = routineSlug(name);
  const validName = slug !== "";

  const create = async (from: { example: string } | { yaml: string }) => {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ file: string }>("/api/routines/new", { name: slug, ...from });
      setOpen(false);
      setName("");
      setDraft(null);
      onCreated(r.file);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <div className="actions"><button onClick={() => setOpen(true)} style={{ minHeight: 44 }}>New routine</button></div>;
  return (
    <div className="card routine-editor">
      <input aria-label="Routine name" placeholder="Name, e.g. koufu daily tasks" value={name} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setName(e.target.value)} />
      {validName ? slug !== name.trim() && <div className="sub">The file will be called {slug}.yml</div> : name.trim() !== "" && <div className="sub">Use letters or digits in the name.</div>}
      {validName && draft === null && <AskAgent name={slug} label="Say what it should do" placeholder="e.g. every weekday at 9, run the tests in ~/code/shop and ask me before it deploys" onYaml={setDraft} />}
      {draft !== null && (
        <>
          <textarea aria-label="Written routine" className="routine-text" value={draft} rows={14} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" onChange={(e) => setDraft(e.target.value)} />
          <div className="notice">Nothing is saved yet. Create it when it reads right; it can be changed after.</div>
        </>
      )}
      {draft === null && (
        <>
          <div className="sub">Or start from an example, to edit by hand:</div>
          <select aria-label="Start from" value={example} onChange={(e) => setExample(e.target.value)}>
            {EXAMPLES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      <div className="actions">
        {draft !== null
          ? <button className="primary" disabled={busy || !validName} onClick={() => void create({ yaml: draft })} style={{ minHeight: 44 }}>Create routine</button>
          : <button disabled={busy || !validName} onClick={() => void create({ example })} style={{ minHeight: 44 }}>Use the example</button>}
        {draft !== null && <button disabled={busy} onClick={() => setDraft(null)} style={{ minHeight: 44 }}>Discard</button>}
        <button disabled={busy} onClick={() => (setOpen(false), setDraft(null))} style={{ minHeight: 44 }}>Cancel</button>
      </div>
    </div>
  );
}
