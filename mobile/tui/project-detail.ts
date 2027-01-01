// What a tapped project row opens to on the phone's Projects page (ui/ProjectDetail.tsx), in the text client: → on a project in
// Open a project reads GET /api/projects/detail and shows where its git stands, the panes already working in the folder (rex `rx:`
// panes included, whose ids open like any other) and its latest sessions, so a person sees a pane is already there before Enter
// starts a second one. 1-9 open a pane or a session, Enter still starts a new shell, Esc comes back to the list.
// The wording is the phone's (gitLabel, commitLine, STATUS_LABEL, agoLabel).

import { agoLabel, commitLine, gitLabel, STATUS_LABEL } from "../web/src/logic.ts";
import type { ProjectDetail } from "../web/src/types.ts";
import { t } from "./theme.ts";
import { clip } from "./term.ts";

export interface DetailState extends ProjectDetail {
  name: string;
}

/** A pane or a session picked with its digit. */
export type DetailPick = { pane: ProjectDetail["panes"][number] } | { session: ProjectDetail["sessions"][number] };

export const detailPath = (name: string): string => `/api/projects/detail?name=${encodeURIComponent(name)}`;

/** The digits name as many rows as one key can: the panes first, then the sessions, as the screen lists them. */
export const detailPicks = (d: ProjectDetail): DetailPick[] => [...d.panes.map((pane) => ({ pane })), ...d.sessions.map((session) => ({ session }))].slice(0, 9);

/** "back" and "open" are for the caller to act on; a digit answers with what it names. */
export function detailKey(d: DetailState, k: string): "back" | "open" | DetailPick | null {
  if (k === "esc" || k === "left" || k === "backspace" || k === "q") return "back";
  if (k === "enter") return "open";
  return (/^[1-9]$/.test(k) && detailPicks(d)[Number(k) - 1]) || null;
}

export function detailLines(d: DetailState, now: number, w: number): string[] {
  const branch = gitLabel(d.git);
  const commit = commitLine(d.git, now);
  const picks = detailPicks(d);
  const row = (i: number, text: string, meta: string) => clip(`  ${t.cyan(String(i + 1))} ${t.fg(text)}${meta ? t.muted(`  ${meta}`) : ""}`, w);
  const out = [t.accent(d.name), t.bold("Git"), branch ? `  ${t.fg(branch)}` : t.muted("  Not a git repository.")];
  if (commit) out.push(t.muted(`  ${commit}`));
  out.push(t.bold("Panes"));
  if (!d.panes.length) out.push(t.muted("  None open."));
  picks.forEach((p, i) => {
    if ("pane" in p) out.push(row(i, p.pane.name, [p.pane.agent, STATUS_LABEL[p.pane.status]].filter(Boolean).join(" · ")));
  });
  out.push(t.bold("Recent sessions"));
  if (!d.sessions.length) out.push(t.muted("  None yet."));
  picks.forEach((p, i) => {
    if ("session" in p) out.push(row(i, p.session.title, `${p.session.agent} · ${agoLabel(p.session.updated, now)}`));
  });
  return out;
}
