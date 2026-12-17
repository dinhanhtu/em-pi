import { get } from "../api.ts";
import { fromList, type GhostSource } from "./ghostList.ts";

/** The newest command in the host's zsh history that continues the line. */
export const shellHistory: GhostSource = (line, signal) =>
  get<{ commands: string[] }>(`/api/console/history?prefix=${encodeURIComponent(line)}&limit=1`, signal).then((r) => r.commands[0] ?? null);

/** The newest commit subject of the pane's repository that continues the line; the server answers nothing outside a repository. */
export const commitSubjects = (paneId: string): GhostSource => (line, signal) =>
  get<{ subjects: string[] }>(`/api/panes/${encodeURIComponent(paneId)}/git/subjects?prefix=${encodeURIComponent(line)}&limit=1`, signal).then((r) => r.subjects[0] ?? null);

/** Commands sent from this phone first (zsh may not have written them yet), then the host's history. */
export const listThenShell = (list: readonly string[]): GhostSource => async (line, signal) =>
  (await fromList(list)(line, signal)) ?? shellHistory(line, signal);
