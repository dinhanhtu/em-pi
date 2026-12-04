// omp's `ask` tool shows an HTML form. This reads the subset a phone can answer by tapping (groups of radio
// buttons and checkboxes) and works out the keys that fill it in. Anything else (text boxes, dropdowns,
// swipe cards) is marked unsupported and left to the terminal.

export interface AskOption {
  label: string;
  checked: boolean;
  disabled: boolean;
}
export interface AskField {
  question: string;
  multi: boolean;
  options: AskOption[];
}
export interface AskForm {
  fields: AskField[];
  supported: boolean;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e.toLowerCase()] ?? m)));
const clean = (s: string) => decode(s).replace(/\s+/g, " ").trim();
const FLAT_TAGS = new Set(["select", "textarea", "booldeck", "card"]);
const IGNORED_INPUTS = new Set(["hidden", "submit", "button", "reset", "image", "file"]);

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.replace(/^<\/?[\w-]+/, "").matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) out[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

/** Groups of radio buttons and checkboxes in document order; `supported` is false when the form has anything else a tap cannot fill in. */
export function parseAskForm(html: string): AskForm {
  const fields = new Map<string, AskField>();
  const forText = new Map<string, string>();
  let supported = true;
  let legend = "";
  let inLegend = false;
  let lastText = "";
  let label: { text: string; of: string; pending: { option: AskOption; fallback: string }[] } | null = null;
  const loose: { option: AskOption; id: string }[] = [];

  for (const t of html.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []) {
    if (t.startsWith("<!--")) continue;
    if (t[0] !== "<") {
      if (inLegend) legend += t;
      else if (label) label.text += t;
      else if (clean(t)) lastText = clean(t);
      continue;
    }
    const name = /^<\/?([\w-]+)/.exec(t)?.[1]?.toLowerCase() ?? "";
    const closing = t.startsWith("</");
    if (FLAT_TAGS.has(name)) supported = false;
    else if (name === "legend") inLegend = !closing;
    else if (name === "fieldset") legend = "";
    else if (name === "label") {
      if (closing) {
        if (label) {
          const text = clean(label.text);
          for (const p of label.pending) p.option.label = text || p.fallback;
          if (label.of && text) forText.set(label.of, text);
        }
        label = null;
      } else {
        label = { text: "", of: attrs(t).for ?? "", pending: [] };
      }
    } else if (name === "input" && !closing) {
      const a = attrs(t);
      const type = (a.type ?? "text").toLowerCase();
      if (IGNORED_INPUTS.has(type)) continue;
      if (type !== "radio" && type !== "checkbox") {
        supported = false;
        continue;
      }
      const key = `${type}\0${a.name ?? ""}`;
      let field = fields.get(key);
      if (!field) {
        field = { question: clean(legend) || lastText || (a.name ?? ""), multi: type === "checkbox", options: [] };
        fields.set(key, field);
      }
      const fallback = clean(a["aria-label"] ?? a.title ?? a.value ?? a.name ?? "");
      const option: AskOption = { label: fallback, checked: "checked" in a, disabled: "disabled" in a };
      field.options.push(option);
      if (label) label.pending.push({ option, fallback });
      else if (a.id) loose.push({ option, id: a.id });
    }
  }
  for (const l of loose) l.option.label = forText.get(l.id) ?? l.option.label;
  const list = [...fields.values()];
  // A field with nothing to choose is skipped by omp's cursor, which would put the keys out of step.
  return { fields: list, supported: supported && list.length > 0 && list.every((f) => f.options.some((o) => !o.disabled)) };
}

/** omp adds a free-text "Other" row to a group, unless one of the options already says so. */
export const otherRow = (f: AskField) => f.options.length >= 2 && !f.options.some((o) => /^\s*other\b/i.test(o.label));
/** The rows omp's cursor visits in a field: its enabled options, then "Other" unless an option already says so. */
const rowCount = (f: AskField) => f.options.filter((o) => !o.disabled).length + (otherRow(f) ? 1 : 0);

export type AskKey = "Up" | "Down" | "Enter" | "Space";
/** A key, or text typed into the box a row opens. */
export type AskStep = AskKey | { text: string };
export interface AskPlan {
  /** Moves the cursor to the top, toggles what must change, and (several questions) rests on Submit. */
  keys: AskStep[];
  /** For several questions: Enter on Submit, sent after the screen is checked. */
  submit: AskKey[];
  /** Questions that will have an answer ("N of M answered"); null when the form has just one question. */
  answered: number | null;
}

/**
 * The keys that make `picks` (option numbers per field) the answer. omp moves one cursor down the rows of all
 * fields in turn and stops at both ends, so Up past the top always lands on the first row. Space picks or
 * toggles the row; only differences from the form's own defaults are pressed.
 *
 * `others` is a typed answer per question (null for none): the cursor goes to the "Other" row, Space opens its box, the text
 * is typed and Enter keeps it, which moves the cursor on to the next question (or Submit). A question answered that way
 * has no option picked, except a multi-choice one, where the typed answer comes in addition.
 */
export function askPlan(form: AskForm, picks: unknown, others?: unknown): AskPlan | null {
  const { fields } = form;
  if (!form.supported || !Array.isArray(picks) || picks.length !== fields.length) return null;
  const typed = typedAnswers(fields, others);
  if (!typed) return null;
  const rows = fields.map((f) => f.options.flatMap((o, i) => (o.disabled ? [] : [i])));
  const total = fields.reduce((n, f) => n + rowCount(f), 0);
  const sole = fields.length === 1;
  const keys: AskStep[] = Array(total + 1).fill("Up");
  let offset = 0;
  let at = 0;
  const go = (to: number) => {
    keys.push(...Array<AskKey>(to - at).fill("Down"));
    at = to;
  };
  for (const [fi, f] of fields.entries()) {
    const want = picks[fi];
    const text = typed[fi] ?? null;
    if (!Array.isArray(want)) return null;
    if (text === null ? want.length === 0 || (!f.multi && want.length !== 1) : !f.multi && want.length !== 0) return null;
    const set = new Set<number>(want);
    if (set.size !== want.length || want.some((n) => !Number.isInteger(n) || !rows[fi]!.includes(n))) return null;
    const checked = f.options.flatMap((o, i) => (o.checked ? [i] : []));
    const had = new Set(f.multi ? checked : checked.slice(-1));
    const change = f.multi ? [...rows[fi]!].filter((i) => set.has(i) !== had.has(i)) : text !== null ? [] : (sole || !had.has(want[0])) ? [want[0] as number] : [];
    for (const i of change) {
      go(offset + rows[fi]!.indexOf(i));
      if (!sole || f.multi) keys.push("Space");
    }
    if (text !== null) {
      go(offset + rowCount(f) - 1); // "Other" is the last row of its question
      keys.push("Space", { text }, "Enter");
      at = offset + rowCount(f); // Enter keeps the text and moves on
    }
    offset += rowCount(f);
  }
  // A lone single-choice question is submitted by the Enter that keeps its typed answer; a lone multi-choice one still rests on Submit.
  if (sole) return { keys: [...keys, ...(typed[0] !== null && !fields[0]!.multi ? [] : (["Enter"] as const))], submit: [], answered: null };
  go(total);
  return { keys, submit: ["Enter"], answered: picks.length };
}

const MAX_TYPED = 300;

/** One typed answer per question: null for none. Null overall when `others` does not fit (not a list of these, or text for a question that has no "Other" row). */
function typedAnswers(fields: AskField[], others: unknown): (string | null)[] | null {
  if (others === undefined) return fields.map(() => null);
  if (!Array.isArray(others) || others.length !== fields.length) return null;
  const out: (string | null)[] = [];
  for (const [i, v] of others.entries()) {
    if (v === null || v === undefined) {
      out.push(null);
      continue;
    }
    if (typeof v !== "string") return null;
    const text = v.replace(/\s+/g, " ").trim();
    if (text.length > MAX_TYPED || (text && !otherRow(fields[i]!))) return null;
    out.push(text || null);
  }
  return out;
}
