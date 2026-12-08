// The text client's screens as lines, from the app's state.

import type { App } from "./app.ts";
import { inboxCount } from "../web/src/routineLogic.ts";
import { c, clip, pad } from "./term.ts";
import { gateForm, headerLines, inboxItems, liveRuns, paneItems, sessionItems, statsItems, transcriptLines } from "./views.ts";

export function renderApp(app: App): string[] {
  const { w, h } = app.size();
  const m = app.mode;
  const badges = { panes: app.panes.filter((p) => p.agent && p.status === "attention").length, inbox: inboxCount(app.gates.length, app.runs), sessions: 0, stats: 0 };
  const ap = app.autopilotUntil ? `Autopilot on until ${new Date(app.autopilotUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} (A to turn off)` : null;
  const body = Math.max(3, h - 4);
  let lines: string[];
  let hint = "↑↓ move · Enter open · Tab switch · r refresh · A autopilot · q quit";
  if (m.k === "pane") {
    lines = [c.bold(m.title), ...m.lines.slice(-(body - 2)).map((l) => clip(l, w))];
    if (m.typing !== null) lines.push(`${c.cyan("›")} ${m.typing}${c.inverse(" ")}`);
    hint = m.typing !== null ? "Enter send · Esc cancel" : "i type · e Enter · x Esc · y/n · r refresh · q back";
  } else if (m.k === "read") {
    const all = transcriptLines(m.entries, w);
    const start = Math.min(m.from, Math.max(0, all.length - (body - 1)));
    m.from = m.from >= all.length ? Number.MAX_SAFE_INTEGER : start;
    lines = [c.bold(m.title), ...all.slice(start, start + body - 1)];
    hint = `↑↓ PgUp/PgDn scroll · g/G top/bottom${m.cursor !== null ? " · o older" : ""} · q back`;
  } else if (m.k === "gate") {
    lines = gateForm(m.form.gate, m.form.cursor, m.form.picked, m.form.typed, w);
    hint = m.form.gate.input === "text" ? "type · Enter send · Esc back" : `↑↓ move · Space ${m.form.gate.multi ? "tick" : "choose"} · Enter send · Esc back`;
  } else if (m.k === "confirm") lines = [m.text];
  else if (app.tab === "panes") {
    lines = paneItems(app.panes, app.sel.panes, body, w, app.showAll, app.filter.panes);
    hint = `↑↓ move · Enter open · p pin · ${app.showAll ? "a agents" : "a all"} · / filter${app.filter.panes ? " · Esc clear" : ""} · Tab switch · q quit`;
  }
  else if (app.tab === "inbox") {
    lines = inboxItems(app.gates, app.runs, app.sel.inbox, body, w);
    const r = liveRuns(app.runs)[app.sel.inbox - app.gates.length];
    if (r) hint = `↑↓ move · Enter ${r.status === "failed" ? "retry" : "stop"} · Tab switch · r refresh · A autopilot · q quit`;
  }
  else if (app.tab === "stats") {
    lines = statsItems(app.stats, app.range, w);
    hint = "[ ] change the range · r refresh · Tab switch · q quit";
  } else {
    lines = sessionItems(app.sessions, app.sel.sessions, body, w, app.filter.sessions);
    hint = `↑↓ move · Enter read · h hand over · / filter${app.filter.sessions ? " · Esc clear" : ""} · r refresh · q quit`;
  }
  const activeFilter = m.k === "list" && (app.tab === "panes" || app.tab === "sessions") ? app.filter[app.tab] : "";
  if (m.k === "list" && app.filtering && (app.tab === "panes" || app.tab === "sessions")) hint = "type to filter · Enter keep · Esc clear";
  const foot = m.k === "list" && app.filtering
    ? `${c.cyan("/")}${activeFilter}${c.inverse(" ")}`
    : app.toast
      ? (app.toast.bad ? c.red(app.toast.text) : c.green(app.toast.text))
      : activeFilter
        ? c.dim(`Filter: ${activeFilter} (Esc clears)`)
        : "";
  const out = [...headerLines(app.tab, badges, app.quota, ap, w), ...lines.slice(0, body)];
  while (out.length < h - 2) out.push("");
  // Nothing may be longer than the terminal is wide, or it wraps and pushes the header off the top.
  return [...out, pad(foot, w), c.dim(hint)].map((l) => clip(l, w));
}
