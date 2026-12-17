// omp's `ask` tool shows an HTML form: radio/checkbox groups and `<booldeck>` swipe cards.
// Anything else (text boxes, dropdowns, textareas) is marked unsupported and left to the terminal.

export interface AskOption {
  label: string;
  description?: string;
  checked: boolean;
  disabled: boolean;
}
export interface AskField {
  question: string;
  multi: boolean;
  options: AskOption[];
}
export interface AskDeckCard {
  name: string;
  body: string;
  yes: string;
  no: string;
}
export interface AskDeck {
  intro: string;
  cards: AskDeckCard[];
}
export interface AskForm {
  fields: AskField[];
  deck?: AskDeck;
  supported: boolean;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1]!.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENTITIES[e.toLowerCase()] ?? m)));
const clean = (s: string) => decode(s).replace(/\s+/g, " ").trim();
const FLAT_TAGS = new Set(["select", "textarea"]);
const IGNORED_INPUTS = new Set(["hidden", "submit", "button", "reset", "image", "file"]);

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.replace(/^<\/?[\w-]+/, "").matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) out[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

/** Readable plain text from an HTML snippet, preserving block line breaks and `<img alt>` placeholders. */
function htmlText(fragment: string): string {
  const parts: string[] = [];
  for (const t of fragment.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? []) {
    if (t.startsWith("<!--")) continue;
    if (t[0] !== "<") {
      parts.push(decode(t));
      continue;
    }
    const name = /^<\/?([\w-]+)/.exec(t)?.[1]?.toLowerCase() ?? "";
    const closing = t.startsWith("</");
    if (!closing && name === "img") {
      const alt = clean(attrs(t).alt ?? "");
      if (alt) parts.push(`\n[${alt}]\n`);
    } else if (!closing && name === "br") {
      parts.push("\n");
    } else if (/^(p|div|li|h[1-6]|pre|blockquote|tr)$/.test(name)) {
      parts.push("\n");
      if (!closing && name === "li") parts.push("• ");
    }
  }
  return parts
    .join("")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function parseBooldeck(html: string): AskForm | null {
  const deckOpen = /<booldeck\b[^>]*>/i.exec(html);
  if (!deckOpen) return null;
  const deckAttr = attrs(deckOpen[0]);
  const defaultYes = clean(deckAttr.yes ?? "") || "Yes";
  const defaultNo = clean(deckAttr.no ?? "") || "No";
  const cards: AskDeckCard[] = [];
  for (const m of html.matchAll(/<card\b([^>]*)>([\s\S]*?)<\/card>/gi)) {
    const a = attrs(`<card${m[1]}>`);
    const body = htmlText(m[2] ?? "");
    const name = clean(a.name ?? "");
    if (!name || !body) return { fields: [], supported: false };
    cards.push({
      name,
      body,
      yes: clean(a.yes ?? "") || defaultYes,
      no: clean(a.no ?? "") || defaultNo,
    });
  }
  // A form with <booldeck> holds only cards: any other control makes it unsupported.
  const outside = html.replace(/<booldeck\b[\s\S]*?<\/booldeck>/gi, "");
  const hasSelectOrText = /<(?:select|textarea)\b/i.test(outside);
  const hasInput = [...outside.matchAll(/<input\b[^>]*>/gi)].some((m) => (attrs(m[0]).type ?? "text").toLowerCase() !== "hidden");
  if (!cards.length || hasSelectOrText || hasInput) return { fields: [], supported: false };
  return { fields: [], deck: { intro: htmlText(outside), cards }, supported: true };
}

/** Groups of radio buttons and checkboxes in document order, or a `<booldeck>` card deck; `supported` is false when the form has anything else a tap cannot fill in. */
export function parseAskForm(html: string): AskForm {
  if (/<booldeck\b|<card\b/i.test(html)) return parseBooldeck(html) ?? { fields: [], supported: false };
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

export type AskKey = "Up" | "Down" | "Left" | "Right" | "Enter" | "Space" | "Escape" | "Tab" | "C-u";
/** A key, or text typed into the box a row opens. */
export type AskStep = AskKey | { text: string };
export type DeckAction = "yes" | "no" | "skip" | "back" | "submit";
export interface DeckScreenState {
  /** 0-based index of the current card, or `total` on the summary screen. */
  index: number;
  total: number;
  done: boolean;
  tally?: string;
  note?: string;
  noteEditing?: boolean;
  previous?: string;
}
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

const cell = (line: string) => line.replace(/^\s*[│┃|]/, "").replace(/[│┃|]\s*$/, "").trim();

/** Live state of an omp `<booldeck>` on the terminal screen, or null when the deck box is not visible. */
export function deckScreenState(screen: string, expectedTotal: number): DeckScreenState | null {
  const lines = screen.split("\n");
  const top = lines.findLastIndex((l) => /^\s*[╭┌─]─*\s*Ask\s*·\s*\d+\s+of\s+\d+\b/.test(l));
  if (top < 0) return null;
  const header = /Ask\s*·\s*(\d+)\s+of\s+(\d+)\b/.exec(lines[top]!);
  if (!header) return null;
  const pos = Number(header[1]);
  const total = Number(header[2]);
  if (!Number.isInteger(pos) || !Number.isInteger(total) || total !== expectedTotal || pos < 1 || pos > total) return null;
  const inner: string[] = [];
  let closed = false;
  for (const l of lines.slice(top + 1)) {
    if (/^\s*[╰└]/.test(l)) {
      closed = true;
      break;
    }
    inner.push(cell(l));
  }
  if (!closed) return null;
  const rows = inner.filter(Boolean);
  const doneAt = rows.findIndex((r) => /That's every card/i.test(r));
  if (doneAt >= 0) {
    const next = rows[doneAt + 1];
    const tally = next && !/sends your answers|goes back|enter send/i.test(next) ? next : undefined;
    return { index: total, total, done: true, ...(tally && { tally }) };
  }
  const footer = rows.at(-1) ?? "";
  const noteEditing = /blank removes/i.test(footer);
  // A collapsed/hidden ask bar has no action footer and no card frame.
  if (!noteEditing && !/(?:skip|back|note|←|→)/i.test(footer)) return null;
  const previous = rows.find((r) => /^[♥✕»]\s/.test(r));
  const noteLine = rows.find((r) => /^✎\s+/.test(r));
  const note = noteLine ? noteLine.replace(/^✎\s+/, "") : undefined;
  return {
    index: pos - 1,
    total,
    done: false,
    ...(note !== undefined && { note }),
    ...(noteEditing && { noteEditing }),
    ...(previous && { previous }),
  };
}

/** Keys to perform one `<booldeck>` step against the verified screen state; null when invalid or out of sync. */
export function deckPlan(deck: AskDeck, state: DeckScreenState, action: DeckAction, note?: unknown): AskStep[] | null {
  if (action === "submit") return state.done ? ["Enter"] : null;
  if (action === "back") return state.index > 0 ? [...(state.noteEditing ? (["Escape"] as const) : []), "Down"] : null;
  if (state.done || state.index < 0 || state.index >= deck.cards.length) return null;
  const steps: AskStep[] = [];
  if (state.noteEditing) steps.push("Escape");
  if (note !== undefined) {
    if (typeof note !== "string") return null;
    const cleaned = note.replace(/\s+/g, " ").trim();
    if (cleaned.length > MAX_TYPED) return null;
    steps.push("Up", "C-u");
    if (cleaned) steps.push({ text: cleaned });
    steps.push("Enter");
  }
  if (action === "yes") steps.push("Right");
  else if (action === "no") steps.push("Left");
  else if (action === "skip") steps.push({ text: "s" });
  else return null;
  return steps;
}
