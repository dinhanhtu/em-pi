import { useEffect, useRef, useState } from "react";
import { get } from "../api.ts";
import { modelMatches, modelProviders, providerOf } from "../modelLogic.ts";
import { GhostInput } from "./GhostInput.tsx";
import { fromLists } from "./ghostList.ts";

// omp's model list is long and slow to build: ask once per page, whichever box asks first.
let cached: string[] | null = null;
let inflight: Promise<void> | null = null;
// agy's models are a separate, optional ask, so the boxes that cannot use agy never wait for it.
let agyCached: string[] | null = null;
let agyInflight: Promise<void> | null = null;
function askAgy(onModels: (m: string[]) => void): void {
  if (agyCached) return;
  agyInflight ??= get<{ models: string[] }>("/api/routines/agy-models")
    .then((r) => { agyCached = r.models; }, () => {})
    .finally(() => { agyInflight = null; });
  void agyInflight.then(() => { if (agyCached) onModels(agyCached); });
}
function askOmp(onModels: (m: string[]) => void): void {
  if (cached) return;
  inflight ??= get<{ models: string[] }>("/api/routines/models")
    .then((r) => { cached = r.models; }, () => {})
    .finally(() => { inflight = null; });
  void inflight.then(() => { if (cached) onModels(cached); });
}

/** A model name (`provider/name`), free text: the list only saves typing. Tapping a row fills it; the chips jump to a provider. */
export function ModelField({ value, onChange, label, placeholder, disabled, hint, withAgy }: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
  disabled?: boolean;
  hint?: string;
  /** Also offer agy's models, named "agy/<model>". */
  withAgy?: boolean;
}) {
  const [omp, setModels] = useState<string[] | null>(cached);
  const [agy, setAgy] = useState<string[]>(agyCached ?? []);
  const models = omp === null ? null : withAgy ? [...omp, ...agy] : omp;
  const [open, setOpen] = useState(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const load = () => {
    if (omp === null) askOmp((m) => alive.current && setModels(m));
    if (withAgy) askAgy((m) => alive.current && setAgy(m));
  };
  return (
    <>
      <label className="field" data-track="Model field">
        <span>{label}</span>
        <GhostInput aria-label={label} placeholder={placeholder} value={value} disabled={disabled} source={(line, signal) => fromLists([models ?? []])(line, signal)} autoCapitalize="off" autoCorrect="off" spellCheck={false} style={{ width: "100%", boxSizing: "border-box", minHeight: 44, borderRadius: 12, border: "1px solid var(--border)", background: "var(--bg)", color: "inherit", padding: "0 12px", font: "inherit", fontSize: 15 }} onFocus={() => { load(); setOpen(true); }} onBlur={() => setTimeout(() => { if (alive.current) setOpen(false); }, 120)} onValue={onChange} />
      </label>
      {/* omp lists hundreds of models: a datalist is unreadable on a phone, so the matches for what is typed are rows, with a chip per provider. */}
      {open && models !== null && models.length > 0 && (
        <div className="model-pick">
          <div className="chips">
            {modelProviders(models).map((p) => (
              <button key={p} type="button" className="chip chip-btn" data-track="Model provider" aria-pressed={providerOf(value) === p} onPointerDown={(e) => e.preventDefault()} onClick={() => onChange(`${p}/`)}>{p}</button>
            ))}
          </div>
          <div className="model-list" role="listbox" aria-label="Models that match">
            {modelMatches(models, value).map((m) => (
              <button key={m} type="button" role="option" aria-selected={m === value} className="model-row" data-track="Pick a model" onPointerDown={(e) => e.preventDefault()} onClick={() => { onChange(m); setOpen(false); }}>
                <span className="model-provider">{providerOf(m)}</span>
                <span className="model-name">{providerOf(m) ? m.slice(providerOf(m).length + 1) : m}</span>
              </button>
            ))}
            {modelMatches(models, value, 1).length === 0 && <div className="sub pad">No model matches. Any name omp takes works: type it.</div>}
          </div>
        </div>
      )}
      {hint && <p className="sub" style={{ whiteSpace: "normal" }}>{hint}</p>}
    </>
  );
}