import { useEffect, useState } from "react";

type Yaml = typeof import("../routineYaml.ts");

/** Schedule and time limits as fields; each change is written into the YAML text below it, which stays the one source. */
export function RoutineForm({ text, onText }: { text: string; onText: (t: string) => void }) {
  const [yaml, setYaml] = useState<Yaml | null>(null);
  useEffect(() => void import("../routineYaml.ts").then(setYaml), []);
  const form = yaml?.readForm(text) ?? null;

  return (
    <details className="run-steps">
      <summary>Schedule and time limits</summary>
      {!yaml && <div className="sub">Loading…</div>}
      {yaml && !form && <div className="sub">The text below is not valid YAML yet; fix it to use these fields.</div>}
      {yaml && form && <Fields yaml={yaml} form={form} text={text} onText={onText} />}
    </details>
  );
}

function Fields({ yaml, form, text, onText }: { yaml: Yaml; form: NonNullable<ReturnType<Yaml["readForm"]>>; text: string; onText: (t: string) => void }) {
  const change = (patch: Partial<typeof form>) => onText(yaml.applyForm(text, { ...form, ...patch }));
  const setWindow = (i: number, v: string) => change({ windows: form.windows.map((w, j) => (j === i ? v.trim() : w)) });
  const setLimit = (id: string, v: string) => change({ steps: form.steps.map((s) => (s.id === id ? { ...s, timeout: v.trim() } : s)) });

  return (
    <div>
      <div className="sub">Days (none = every day)</div>
      <div className="actions">
        {yaml.DAYS.map((d) => (
          <button key={d} aria-pressed={form.days.includes(d)} onClick={() => change({ days: form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d] })} style={{ minHeight: 44, minWidth: 44 }}>{d}</button>
        ))}
      </div>
      <div className="sub">Time windows (none = all day)</div>
      {form.windows.map((w, i) => (
        <div key={i} className="actions">
          <input aria-label={`Window ${i + 1}`} placeholder="09:00-12:00" value={w} inputMode="text" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setWindow(i, e.target.value)} />
          <button aria-label={`Remove window ${i + 1}`} onClick={() => change({ windows: form.windows.filter((_, j) => j !== i) })} style={{ minHeight: 44, minWidth: 44 }}>×</button>
        </div>
      ))}
      <div className="actions"><button disabled={form.windows.length >= 4} onClick={() => change({ windows: [...form.windows, ""] })} style={{ minHeight: 44 }}>Add window</button></div>
      <label className="field"><span className="sub">Repeat every (e.g. 2h, 30m; none = once a day)</span>
        <input aria-label="Repeat every" placeholder="2h" value={form.repeat} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => change({ repeat: e.target.value.trim() })} />
      </label>
      {form.steps.length > 0 && <div className="sub">Time limit per step (e.g. 45m)</div>}
      {form.steps.map((s) => (
        <label key={s.id} className="field"><span className="sub">{s.id}{s.gate ? " · waits for you" : ""}</span>
          <input aria-label={`Time limit of ${s.id}`} placeholder="none" value={s.timeout} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setLimit(s.id, e.target.value)} />
        </label>
      ))}
      <div className="sub">Check shows whether em accepts the values.</div>
    </div>
  );
}
