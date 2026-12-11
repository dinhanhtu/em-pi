import { useEffect, useRef, useState } from "react";
import { get, post } from "../api.ts";
import { useStoredText } from "../hooks.ts";
import { modelMatches, modelProviders, providerOf } from "../modelLogic.ts";

type Draft = { state: "working" | "done" | "failed"; yaml?: string; summary?: string; problem?: string; error?: string };

/** Say what a routine should do (or what to change) in plain words; an agent writes the file text. Saves nothing: the text goes to `onYaml`. */
export function AskAgent({ current, name, project, label, placeholder, initial, onYaml }: {
  current?: string;
  name?: string;
  /** The project folder the routine will live in, so the agent knows where its commands start. */
  project?: string;
  label: string;
  placeholder: string;
  initial?: string;
  onYaml: (yaml: string) => void;
}) {
  const [words, setWords] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [model, setModel] = useStoredText("em-pi.routine-model", "");
  const [models, setModels] = useState<string[] | null>(null);
  const [pickOpen, setPickOpen] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [busy]);

  // omp lists hundreds of models and takes a while to say so: ask once, when the box is first used.
  const loadModels = () => {
    if (models !== null) return;
    setModels([]);
    get<{ models: string[] }>("/api/routines/models").then((r) => alive.current && setModels(r.models), () => {});
  };

  const write = async () => {
    setBusy(true);
    setSeconds(0);
    setError(null);
    setNote(null);
    try {
      const { id } = await post<{ id: string }>("/api/routines/draft", { instruction: words, yaml: current, name, project: project || undefined, model: model.trim() || undefined });
      for (;;) {
        await new Promise((r) => setTimeout(r, 2000));
        if (!alive.current) return;
        const d = await get<Draft>(`/api/routines/draft/${id}`);
        if (d.state === "working") continue;
        if (d.state === "failed" || !d.yaml) throw new Error(d.error ?? "No answer.");
        onYaml(d.yaml);
        setWords("");
        setNote(d.problem ? `Written, but em does not accept it yet: ${d.problem} Fix it below.` : "Written. Read it below, then Check and save.");
        break;
      }
    } catch (err) {
      if (alive.current) setError((err as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  return (
    <div className="ask-agent">
      <label className="field">
        <span>{label}</span>
        <textarea aria-label={label} rows={3} placeholder={placeholder} value={words} disabled={busy} onChange={(e) => setWords(e.target.value)} />
      </label>
      <label className="field">
        <span>Model that writes it (optional)</span>
        <input aria-label="Model that writes it" placeholder="omp's own default" value={model} disabled={busy} autoCapitalize="off" autoCorrect="off" spellCheck={false} style={{ width: "100%", boxSizing: "border-box", minHeight: 44, borderRadius: 12, border: "1px solid var(--border)", background: "var(--bg)", color: "inherit", padding: "0 12px", font: "inherit", fontSize: 15 }} onFocus={() => { loadModels(); setPickOpen(true); }} onBlur={() => setTimeout(() => { if (alive.current) setPickOpen(false); }, 120)} onChange={(e) => setModel(e.target.value)} />
      </label>
      {/* omp lists hundreds of models: a datalist is unreadable on a phone, so the matches for what is typed are rows, with a chip per provider. */}
      {pickOpen && models !== null && models.length > 0 && (
        <div className="model-pick">
          <div className="chips">
            {modelProviders(models).map((p) => (
              <button key={p} type="button" className="chip chip-btn" aria-pressed={providerOf(model) === p} onPointerDown={(e) => e.preventDefault()} onClick={() => setModel(`${p}/`)}>{p}</button>
            ))}
          </div>
          <div className="model-list" role="listbox" aria-label="Models that match">
            {modelMatches(models, model).map((m) => (
              <button key={m} type="button" role="option" aria-selected={m === model} className="model-row" onPointerDown={(e) => e.preventDefault()} onClick={() => { setModel(m); setPickOpen(false); }}>
                <span className="model-provider">{providerOf(m)}</span>
                <span className="model-name">{providerOf(m) ? m.slice(providerOf(m).length + 1) : m}</span>
              </button>
            ))}
            {modelMatches(models, model, 1).length === 0 && <div className="sub pad">No model matches. Any name omp takes works: type it.</div>}
          </div>
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
      {note && <div className="notice" role="status">{note}</div>}
      <div className="actions">
        <button className="primary" disabled={busy || !words.trim()} onClick={() => void write()} style={{ minHeight: 44 }}>{busy ? `Writing… ${seconds} s` : "Write it for me"}</button>
      </div>
    </div>
  );
}
