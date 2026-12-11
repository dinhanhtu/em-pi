import { useState } from "react";
import { post } from "../api.ts";
import { useStoredFlag } from "../hooks.ts";
import { optionsSummary } from "../routineLogic.ts";
import type { RoutineOption } from "../types.ts";

/** The choices a routine file declares (which model or agent its steps use). A step reads the value when it starts, so a pick applies to the next step, also a retry. */
export function RoutineOptions({ name, options, onChanged }: { name: string; options: RoutineOption[]; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useStoredFlag(`em-pi.inbox.${name}.options`, false);
  const pick = async (key: string, value: string) => {
    setSaving(true);
    setError(null);
    try {
      await post(`/api/routines/${encodeURIComponent(name)}/option`, { key, value });
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
    setSaving(false);
  };
  return (
    // Closed by default: four selects took a screen above Plan, and they are changed rarely; a routine left open stays open.
    <details className="run-steps" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary data-track="Options">{optionsSummary(options)}</summary>
      {options.map((o) => (
        <label key={o.key} data-track="Routine option" className="sub">
          {o.label}{" "}
          <select aria-label={`${o.label} for ${name}`} value={o.value} disabled={saving} onChange={(e) => void pick(o.key, e.target.value)} style={{ minHeight: 44 }}>
            {o.choices.map((c) => <option key={c} value={c}>{c}{c === o.default ? " (default)" : ""}</option>)}
          </select>
        </label>
      ))}
      {error && <div className="error" role="alert">{error}</div>}
    </details>
  );
}
