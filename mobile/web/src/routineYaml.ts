// The schedule and step timeouts of a routine file, read from and written back into its YAML text. Edits go through the
// `yaml` Document API, which keeps comments and the way untouched values were written, so the form changes only what it names.
// Loaded on demand (the editor imports this module dynamically): the library is not in the main bundle.

import { type Document, Pair, Scalar, YAMLMap, YAMLSeq, isMap, isSeq, parseDocument } from "yaml";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export interface StepTimeout {
  id: string;
  /** A gate step waits for an answer: its limit is the gate's own `timeout`. */
  gate: boolean;
  timeout: string;
}
export interface RoutineForm {
  days: string[];
  windows: string[];
  repeat: string;
  steps: StepTimeout[];
}

const text = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

function open(yaml: string): Document | null {
  const doc = parseDocument(yaml);
  return doc.errors.length === 0 && isMap(doc.contents) ? doc : null;
}

/** The form's view of a routine text; null while the text is not valid YAML for a routine (it is being typed). */
export function readForm(yaml: string): RoutineForm | null {
  const doc = open(yaml);
  if (!doc) return null;
  const json = doc.toJS() as { schedule?: { days?: unknown; windows?: unknown; repeat?: unknown }; steps?: unknown };
  const s = json.schedule && typeof json.schedule === "object" ? json.schedule : {};
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(text) : []);
  const steps = Array.isArray(json.steps) ? json.steps : [];
  return {
    days: list(s.days).map((d) => d.toLowerCase().slice(0, 3)),
    windows: list(s.windows),
    repeat: text(s.repeat),
    steps: steps.flatMap((st: unknown): StepTimeout[] => {
      const o = st as { id?: unknown; gate?: unknown; timeout?: unknown } | null;
      if (!o || typeof o !== "object" || typeof o.id !== "string") return [];
      const gate = o.gate !== null && typeof o.gate === "object";
      return [{ id: o.id, gate, timeout: text(gate ? (o.gate as { timeout?: unknown }).timeout : o.timeout) }];
    }),
  };
}

/** A one-line list; `quoted` keeps clock times like 09:00-12:00 as text for every YAML reader, as the examples write them. */
function flow(values: string[], quoted = false): YAMLSeq {
  const seq = new YAMLSeq();
  seq.flow = true;
  for (const v of values) {
    const item = new Scalar(v);
    if (quoted) item.type = Scalar.QUOTE_DOUBLE;
    seq.items.push(item);
  }
  return seq;
}

const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** `yaml` with the schedule and the step timeouts of `form` written in; only what differs from the text is touched, so its
 * comments and layout stay. `yaml` itself when it is not a valid routine text or nothing changed. */
export function applyForm(yaml: string, form: RoutineForm): string {
  const doc = open(yaml);
  const cur = readForm(yaml);
  if (!doc || !cur) return yaml;
  const root = doc.contents as YAMLMap;

  let changed = false;
  const days = DAYS.filter((d) => form.days.includes(d));
  if (!same(cur.days, days) || !same(cur.windows, form.windows) || cur.repeat !== form.repeat) {
    changed = true;
    const existing = root.get("schedule");
    const sched = isMap(existing) ? existing : new YAMLMap();
    const put = (key: string, value: YAMLSeq | string | null) => (value === null ? sched.delete(key) : sched.set(key, value));
    if (!same(cur.days, days)) put("days", days.length ? flow(days) : null);
    if (!same(cur.windows, form.windows)) put("windows", form.windows.length ? flow(form.windows, true) : null);
    if (cur.repeat !== form.repeat) put("repeat", form.repeat || null);
    if (sched.items.length === 0) root.delete("schedule");
    else if (!isMap(existing)) {
      // A new schedule reads best above the steps, as the examples have it.
      root.delete("schedule");
      const at = root.items.findIndex((p) => (p.key as Scalar).value === "steps");
      root.items.splice(at < 0 ? root.items.length : at, 0, new Pair(new Scalar("schedule"), sched));
    }
  }

  const steps = root.get("steps");
  if (isSeq(steps)) {
    for (const item of steps.items) {
      if (!isMap(item)) continue;
      const want = form.steps.find((s) => s.id === item.get("id"));
      const have = cur.steps.find((s) => s.id === item.get("id"));
      if (!want || !have || want.timeout === have.timeout) continue;
      changed = true;
      const gate = item.get("gate");
      const target = want.gate && isMap(gate) ? gate : item;
      if (want.timeout) target.set("timeout", want.timeout);
      else target.delete("timeout");
    }
  }
  return changed ? doc.toString({ lineWidth: 0, flowCollectionPadding: false }) : yaml;
}
