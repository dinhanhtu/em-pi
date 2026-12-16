// "tell em-pi to ..." when no agent runs in that project yet: open a window there, start omp, wait until it has drawn its
// prompt, then type the message. Only a project folder named in full can start anything (resolveTell's exact match), and
// the same switch as for a running pane decides whether it goes without asking.

import { join } from "node:path";
import { agentPaneIn } from "./project-routes.ts";
import { LAUNCH_AGENTS } from "./launch.ts";
import { look } from "./pane-press.ts";
import { listPanes, sendLiteralLine } from "./panes.ts";
import { openProject, pickSession, projectList, projectsRoot, type Opened } from "./projects.ts";
import { replyTo, type Replied } from "./reply-routes.ts";
import { resolve } from "./screen.ts";
import { resolveTell, type TellPane } from "./tell.ts";

export type ProjectTell =
  | { kind: "none" | "self" }
  /** A project that already has an agent pane: the message goes there. */
  | { kind: "pane"; pane: TellPane; text: string }
  /** A project with no agent: omp would be started there. */
  | { kind: "start"; project: string; text: string };

/** The project folder a command names exactly, and what is running in it. `from` is the pane the words were typed in. */
export async function resolveProjectTell(text: string, from?: string): Promise<ProjectTell> {
  const projects = (await projectList()).map((p): TellPane => ({ paneId: `project:${p.name}`, name: p.name, folder: p.name }));
  const found = resolveTell(text, projects, from, false);
  if (found.kind !== "match") return { kind: "none" };
  const name = found.pane.name;
  const running = await agentPaneIn(await listPanes(), join(projectsRoot(), name));
  if (running === null) return { kind: "start", project: name, text: found.text };
  return running === from ? { kind: "self" } : { kind: "pane", pane: { paneId: running, name, folder: name }, text: found.text };
}

export interface StartDeps {
  open(project: string): Promise<Opened>;
  launch(paneId: string): Promise<void>;
  /** The omp in `paneId` has drawn its prompt, and the screen has stopped changing. */
  ready(paneId: string): Promise<boolean>;
  send(paneId: string, text: string): Promise<Replied>;
}

const POLLS = 30;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** omp is the agent once the pane's command says so, and drawn once two looks a second apart read the same. */
async function ompReady(paneId: string): Promise<boolean> {
  let before = "";
  for (let i = 0; i < POLLS; i++) {
    await sleep(1000);
    const r = await resolve(paneId);
    if ("ok" in r) return false; // the window closed
    if (r.agent !== "omp") continue;
    const now = (await look(r, 60)).trim();
    if (now && now === before) return true;
    before = now;
  }
  return false;
}

const real: StartDeps = {
  open: async (project) => openProject(projectsRoot(), project, await pickSession()),
  launch: (paneId) => sendLiteralLine(paneId, LAUNCH_AGENTS.omp),
  ready: ompReady,
  send: replyTo,
};

export type Started = { ok: true; paneId: string; sent: boolean; reason?: string } | { ok: false; status: number; error: string };

/** Starts omp in the project and types `text` once it is ready; a window that opened but never got ready is left for the person, and said so. */
export async function startAndTell(project: string, text: string, deps: StartDeps = real): Promise<Started> {
  const opened = await deps.open(project);
  if (!opened.ok) return opened;
  await deps.launch(opened.paneId);
  if (!(await deps.ready(opened.paneId))) return { ok: true, paneId: opened.paneId, sent: false, reason: "Started omp there, but it was not ready in time: say it again in that pane." };
  const sent = await deps.send(opened.paneId, text);
  return sent.ok ? { ok: true, paneId: opened.paneId, sent: true } : { ok: true, paneId: opened.paneId, sent: false, reason: sent.error };
}
