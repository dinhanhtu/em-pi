// The Monitor's plan for the next work day, in the text client: the saved plan by stage, whether one is being written and the
// automatic run. `n` writes a plan now and `a` starts or stops the automatic run; a line's number then `s`, `<` or `>` skips it or moves its
// stage; `d`, `o`, `t` and `m` set whether and when the plan is written each day, whether it notifies and the model that writes it;
// `c` types what to change and asks the model, which answers in the plan's last answer; `p` chooses the panes the plan is for
// (plan-scope.ts); a line's number then `@` sends that line to another pane (plan-pane.ts).

import { agoLabel } from "../web/src/logic.ts";
import { modelOptionsRow, tabInto, type ModelTab } from "./model-complete.ts";
import { dayLabel, hoursLabel, stageNo, type PlanData, type PlanLine } from "../web/src/monitorLogic.ts";
import type { LinePaneState } from "./plan-pane.ts";
import type { ScopeState } from "./plan-scope.ts";
import { wrap } from "./term.ts";
import { t } from "./theme.ts";

export const PLAN_PATH = "/api/monitor/plan";
export const AUTO_PATH = "/api/monitor/auto";
export const LINE_PATH = "/api/monitor/plan/line";
export const SETTINGS_PATH = "/api/monitor/settings";
export const DISCUSS_PATH = "/api/monitor/plan/discuss";

// The server refuses a longer message; stopping at the same length is kinder than a refusal after it was typed.
const TALK_MAX = 1000;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface PlanState {
  data: PlanData | null;
  /** First shown line as asked; MAX_SAFE_INTEGER follows the end, as in the other scrolled screens. */
  from: number;
  /** First line actually shown, which the screen writes back: a step is taken from there, not from an out-of-range ask. */
  at: number;
  /** Digits typed so far: the number of the line a following `s`, `<` or `>` changes, as a count in front of a command. */
  pick: string;
  /** The daily time or the model being typed; Enter saves it, so a wrong time can be corrected without retyping the key. Tab finishes a model from `models`. */
  typed: ({ field: "time" | "model" | "talk" } & ModelTab) | null;
  /** The pane choice, shown in place of the plan while it is open. */
  scope: ScopeState | null;
  /** The pane choice for one line, shown in place of the plan while it is open. */
  linePane: LinePaneState | null;
}

export type PlanSettings = PlanData["settings"];

export interface LineEdit {
  index: number;
  change: { skip?: boolean; stage?: number };
}

export type PlanStep = "back" | "reload" | "now" | "start" | "stop" | "panes" | { pane: number } | { edit: LineEdit } | { set: Partial<Pick<PlanSettings, "enabled" | "notify" | "time" | "model">> } | { talk: string } | { bad: string } | null;

export const startPlan = (data: PlanData | null): PlanState => ({ data, from: 0, at: 0, pick: "", typed: null, scope: null, linePane: null });

/** The automatic run is on while it plans or runs; the server refuses a second start then. */
export const autoOn = (d: PlanData): boolean => d.auto.state === "planning" || d.auto.state === "running";

/** The edit a typed line number and `s`, `<` or `>` ask for, or why it cannot be made. */
function lineEdit(s: PlanState, k: "s" | "<" | ">" | "@"): PlanStep {
  const n = Number(s.pick);
  s.pick = "";
  const l = s.data?.plan?.lines[n - 1];
  if (!n) return { bad: "Type a line's number first, as in 2s (skip line 2) or 2> (a later stage)." };
  if (!l) return { bad: `The plan has no line ${n}.` };
  if (k === "@") return { pane: n - 1 };
  if (k === "s") return { edit: { index: n - 1, change: { skip: !l.skip } } };
  if (k === "<" && stageNo(l) <= 1) return { bad: `Line ${n} is in the first stage already.` };
  return { edit: { index: n - 1, change: { stage: stageNo(l) + (k === ">" ? 1 : -1) } } };
}

/** A key while the time or the model is typed: the typed text is kept after a refused time, as on the Settings screen. */
function typedKey(s: PlanState, typed: NonNullable<PlanState["typed"]>, k: string): PlanStep {
  typed.note = typed.options = undefined;
  if (k === "tab") typed.field === "model" && tabInto(typed);
  else if (k === "esc") s.typed = null;
  else if (k === "enter") {
    const v = typed.text.trim();
    if (typed.field === "time" && !HHMM.test(v)) return { bad: "The time is HH:MM, such as 17:30." };
    if (typed.field === "talk" && !v) return { bad: "Write what you want changed in the plan, or Esc." };
    s.typed = null;
    return typed.field === "talk" ? { talk: v } : { set: { [typed.field]: v } };
  } else if (k === "backspace") typed.text = [...typed.text].slice(0, -1).join("");
  else if ([...k].length === 1 && k >= " " && (typed.field !== "talk" || [...typed.text].length < TALK_MAX)) typed.text += k;
  return null;
}

/** One key: scrolls, or names what to ask the server; the caller sends it. */
export function planKey(s: PlanState, k: string): PlanStep {
  if (s.typed) return typedKey(s, s.typed, k);
  if (k === "esc" && s.pick) {
    s.pick = "";
    return null;
  }
  if (k === "q" || k === "esc") return "back";
  if (/^[0-9]$/.test(k)) {
    s.pick = (s.pick + k).replace(/^0+/, "").slice(0, 3);
    return null;
  }
  if (k === "s" || k === "<" || k === ">" || k === "@") return lineEdit(s, k);
  if (k === "r") return "reload";
  if (k === "p") return "panes";
  if (s.data && (k === "d" || k === "o")) return { set: k === "d" ? { enabled: !s.data.settings.enabled } : { notify: !s.data.settings.notify } };
  if (s.data && (k === "t" || k === "m")) s.typed = k === "t" ? { field: "time", text: s.data.settings.time } : { field: "model", text: s.data.settings.model };
  if (k === "c") {
    if (!s.data?.plan) return { bad: "Write a plan first, then talk about it." };
    s.typed = { field: "talk", text: "" };
  }
  if (k === "n") return "now";
  if (k === "a") return s.data && autoOn(s.data) ? "stop" : "start";
  const step = k === "up" || k === "k" ? -1 : k === "down" || k === "j" ? 1 : k === "pgup" || k === "ctrl-u" ? -10 : k === "pgdn" || k === "ctrl-d" ? 10 : 0;
  if (step) s.from = Math.max(0, s.at + step);
  else if (k === "g") s.from = 0;
  else if (k === "G") s.from = Number.MAX_SAFE_INTEGER;
  return null;
}

const AUTO_WORDS: Record<PlanData["auto"]["state"], string> = { off: "off", planning: "planning", running: "running", stopped: "stopped", done: "done" };

function status(d: PlanData): string[] {
  const out: string[] = [];
  if (d.status.state === "working") out.push(t.orange("  Writing the plan…"));
  if (d.status.state === "failed") out.push(t.red(`  The last plan failed: ${d.status.error}`));
  if (d.auto.state !== "off") out.push(`  ${t.fg("Automatic run")} ${t.cyan(AUTO_WORDS[d.auto.state])}${d.auto.stage ? t.muted(` · stage ${d.auto.stage}`) : ""}${d.auto.message ? t.muted(` · ${d.auto.message}`) : ""}`);
  return out;
}

const onOff = (b: boolean): string => (b ? t.green("on") : t.muted("off"));

function settingRows(s: PlanState, d: PlanData, w: number): string[] {
  const { enabled, time, notify, model } = d.settings;
  const row = `  ${t.fg("Written each day")} ${onOff(enabled)}${t.muted(` at ${time}`)}  ${t.fg("Notifies")} ${onOff(notify)}  ${t.fg("Model")} ${t.muted(model || "omp's own default")}`;
  if (!s.typed) return [row];
  const { field, text } = s.typed;
  if (field === "talk") {
    const rows = wrap(text, Math.max(10, w - 4));
    rows[rows.length - 1] += "\0";
    return [row, `  ${t.accent("What to change in the plan")}`, ...rows.map((r) => `  ${t.fg(r.replace("\0", t.cyan("▏")))}`)];
  }
  const { note, options } = s.typed;
  return [row, `  ${t.accent(field === "time" ? "Time (HH:MM)" : "Model (empty: omp's own default; Tab finishes)")} ${t.fg(text)}${t.cyan("▏")}`, ...(note ? [`  ${t.orange(note)}`] : []), ...(options?.length ? [t.muted(modelOptionsRow(options))] : [])];
}

function lineRows(l: PlanLine, no: number, w: number): string[] {
  const who = l.pane ? `@${l.pane}` : "no pane";
  const mark = l.skip ? t.muted("✕") : t.green("•");
  const task = l.skip ? t.muted(l.task) : t.fg(l.task);
  const first = `${t.muted(String(no).padStart(3))} ${mark} ${task}  ${t.muted(`${l.project} · ${hoursLabel(l.minutes)} · ${who}${l.skip ? " · skipped" : ""}`)}`;
  return [first, ...(l.why ? wrap(l.why, Math.max(10, w - 6)).map((r) => `      ${t.muted(r)}`) : [])];
}

/** Every line of the screen, unscrolled: what the plan is for, how it was made, its stages and the automatic run. */
export function planLines(s: PlanState, w: number, now = Date.now()): string[] {
  const d = s.data;
  if (!d) return [t.muted("  Reading the plan…")];
  const out = [...status(d), ...settingRows(s, d, w)];
  const p = d.plan;
  if (!p) return [...out, t.muted(`  No plan yet. One is written each day at ${d.settings.time}${d.settings.enabled ? "" : " (switched off)"}; n writes one now.`)];
  out.push(`  ${t.accent(`Plan for ${dayLabel(p.for)}`)}  ${t.muted(`written ${agoLabel(p.madeAt, now)}${p.model ? ` · ${p.model}` : ""}`)}`);
  if (p.summary) out.push(...wrap(p.summary, Math.max(10, w - 4)).map((r) => `  ${t.soft(r)}`));
  const stages = [...new Set(p.lines.map(stageNo))].sort((a, b) => a - b);
  for (const n of stages) {
    const lines = p.lines.map((l, i) => ({ l, no: i + 1 })).filter((x) => stageNo(x.l) === n);
    const live = lines.filter((x) => !x.l.skip).map((x) => x.l);
    out.push("", `${t.accent(`Stage ${n}`)} ${t.muted(`${live.length} task${live.length === 1 ? "" : "s"}${live.length > 1 ? ", together" : ""} · ${hoursLabel(live.reduce((a, l) => a + l.minutes, 0))}`)}`);
    out.push(...lines.flatMap((x) => lineRows(x.l, x.no, w)));
  }
  const talk = p.chat?.filter((c) => c.from === "plan").at(-1);
  if (talk) out.push("", t.accent("Last answer about the plan"), ...wrap(talk.text, Math.max(10, w - 4)).map((r) => `  ${t.soft(r)}`));
  return out;
}

export const planHint = (s: PlanState): string =>
  s.typed ? (s.typed.field === "model" ? "Enter save · Tab finish the name · Esc cancel" : "Enter save · Esc cancel") : `${s.pick ? `line ${s.pick}: s skip · < > stage · @ pane · Esc drop` : "↑↓ PgUp/PgDn scroll · 2s skip line 2 · 2< 2> its stage · 2@ its pane"} · d daily · o notify · t time · m model · p panes · c talk about it · n plan now · a ${s.data && autoOn(s.data) ? "stop the automatic run" : "plan and run automatically"} · r read again · q back`;

/** What a step sends, and the words that say it was done; the caller shows a refusal as the server words it. */
export function planRequest(step: "now" | "start" | "stop"): { path: string; body?: unknown; done: string } {
  if (step === "now") return { path: PLAN_PATH, done: "Writing the plan…" };
  return { path: AUTO_PATH, body: { action: step }, done: step === "start" ? "Planning and running automatically." : "Stopped the automatic run." };
}

/** What a changed setting sends: the server takes the four together, so the unchanged ones are sent as they are. */
export function settingsRequest(cur: PlanSettings, set: Partial<PlanSettings>): { path: string; body: unknown; done: string } {
  const { enabled, time, tz, notify, model } = { ...cur, ...set };
  const done = "enabled" in set ? `The plan is ${enabled ? "written" : "no longer written"} each day.` : "notify" in set ? `The plan ${notify ? "notifies you" : "no longer notifies you"}.` : "time" in set ? `The plan is written at ${time}.` : model ? `The plan is written by ${model}.` : "The plan is written by omp's own default model.";
  return { path: SETTINGS_PATH, body: { enabled, time, tz, notify, model }, done };
}

/** What asking about the plan sends: the model answers in the plan's last answer and may revise its lines. */
export const talkRequest = (message: string): { path: string; body: unknown; done: string } => ({ path: DISCUSS_PATH, body: { message }, done: "Asked. The answer shows under the plan." });

/** What a line edit sends, and the words that say it was done. */
export const lineRequest = (e: LineEdit): { path: string; body: unknown; done: string } => ({
  path: LINE_PATH,
  body: { index: e.index, ...e.change },
  done: e.change.stage ? `Line ${e.index + 1} is in stage ${e.change.stage}.` : e.change.skip ? `Line ${e.index + 1} is skipped.` : `Line ${e.index + 1} is back in the plan.`,
});
