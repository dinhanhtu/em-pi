// The Monitor's plan for the next work day, in the text client: the saved plan by stage, whether one is being written and the
// automatic run. `n` writes a plan now and `a` starts or stops the automatic run; editing a line and talking about the plan stay on the phone.

import { agoLabel } from "../web/src/logic.ts";
import { dayLabel, hoursLabel, stageNo, type PlanData, type PlanLine } from "../web/src/monitorLogic.ts";
import { wrap } from "./term.ts";
import { t } from "./theme.ts";

export const PLAN_PATH = "/api/monitor/plan";
export const AUTO_PATH = "/api/monitor/auto";

export interface PlanState {
  data: PlanData | null;
  /** First shown line as asked; MAX_SAFE_INTEGER follows the end, as in the other scrolled screens. */
  from: number;
  /** First line actually shown, which the screen writes back: a step is taken from there, not from an out-of-range ask. */
  at: number;
}

export type PlanStep = "back" | "reload" | "now" | "start" | "stop" | null;

export const startPlan = (data: PlanData | null): PlanState => ({ data, from: 0, at: 0 });

/** The automatic run is on while it plans or runs; the server refuses a second start then. */
export const autoOn = (d: PlanData): boolean => d.auto.state === "planning" || d.auto.state === "running";

/** One key: scrolls, or names what to ask the server; the caller sends it. */
export function planKey(s: PlanState, k: string): PlanStep {
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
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

function lineRows(l: PlanLine, w: number): string[] {
  const who = l.pane ? `@${l.pane}` : "no pane";
  const mark = l.skip ? t.muted("✕") : t.green("•");
  const task = l.skip ? t.muted(l.task) : t.fg(l.task);
  const first = `  ${mark} ${task}  ${t.muted(`${l.project} · ${hoursLabel(l.minutes)} · ${who}${l.skip ? " · skipped" : ""}`)}`;
  return [first, ...(l.why ? wrap(l.why, Math.max(10, w - 6)).map((r) => `      ${t.muted(r)}`) : [])];
}

/** Every line of the screen, unscrolled: what the plan is for, how it was made, its stages and the automatic run. */
export function planLines(s: PlanState, w: number, now = Date.now()): string[] {
  const d = s.data;
  if (!d) return [t.muted("  Reading the plan…")];
  const out = [...status(d)];
  const p = d.plan;
  if (!p) return [...out, t.muted(`  No plan yet. One is written each day at ${d.settings.time}${d.settings.enabled ? "" : " (switched off)"}; n writes one now.`)];
  out.push(`  ${t.accent(`Plan for ${dayLabel(p.for)}`)}  ${t.muted(`written ${agoLabel(p.madeAt, now)}${p.model ? ` · ${p.model}` : ""}`)}`);
  if (p.summary) out.push(...wrap(p.summary, Math.max(10, w - 4)).map((r) => `  ${t.soft(r)}`));
  const stages = [...new Set(p.lines.map(stageNo))].sort((a, b) => a - b);
  for (const n of stages) {
    const lines = p.lines.filter((l) => stageNo(l) === n);
    const live = lines.filter((l) => !l.skip);
    out.push("", `${t.accent(`Stage ${n}`)} ${t.muted(`${live.length} task${live.length === 1 ? "" : "s"}${live.length > 1 ? ", together" : ""} · ${hoursLabel(live.reduce((a, l) => a + l.minutes, 0))}`)}`);
    out.push(...lines.flatMap((l) => lineRows(l, w)));
  }
  const talk = p.chat?.filter((c) => c.from === "plan").at(-1);
  if (talk) out.push("", t.accent("Last answer about the plan"), ...wrap(talk.text, Math.max(10, w - 4)).map((r) => `  ${t.soft(r)}`));
  return out;
}

export const planHint = (s: PlanState): string =>
  `↑↓ PgUp/PgDn scroll · n plan now · a ${s.data && autoOn(s.data) ? "stop the automatic run" : "plan and run automatically"} · r read again · q back`;

/** What a step sends, and the words that say it was done; the caller shows a refusal as the server words it. */
export function planRequest(step: "now" | "start" | "stop"): { path: string; body?: unknown; done: string } {
  if (step === "now") return { path: PLAN_PATH, done: "Writing the plan…" };
  return { path: AUTO_PATH, body: { action: step }, done: step === "start" ? "Planning and running automatically." : "Stopped the automatic run." };
}
