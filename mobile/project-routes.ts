// GET /api/projects lists the project folders; POST /api/projects/open {name, agent?} opens one in a new rex window (tmux when rex is not running) and, with
// an agent ("omp", "claude" or "agy"), starts it there with the same command as the pane's open-an-agent buttons. `draft` (one line) is typed into the
// new shell without Enter, for a command that needs a real tty.
// POST /api/projects/note {name, text} hands a list of issues to a project's agent: it types the note into a live agent
// pane there, and when the project has none it opens one with omp and answers sent:false — the phone then leaves the
// note in that pane's input box as a draft, so nothing is typed while the agent is still booting.

import { join } from "node:path";
import { MAX_LINE_CHARS, agentOf } from "./agents.ts";
import { APPROVAL_AGENTS } from "./approval.ts";
import { approvalOf, DEEP_LINES } from "./approval-deep.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { LAUNCH_AGENTS, isLaunchAgent } from "./launch.ts";
import { look } from "./pane-press.ts";
import { listPanes, sendLiteralLine, sendText as typeUnsent, type PaneInfo } from "./panes.ts";
import { insideOf, isProjectPath, openProject, openTarget, pickSession, projectList, projectsRoot, type Opened } from "./projects.ts";
import { currentAsk } from "./ask-routes.ts";
import { resolve, sendText, type Failure, type Resolved } from "./screen.ts";

export interface ProjectDeps {
  open(name: unknown, session: string | null): Promise<Opened>;
  type(paneId: string, text: string): Promise<void>;
  draft(paneId: string, text: string): Promise<void>;
}
const real: ProjectDeps = { open: (name, session) => openProject(projectsRoot(), name, session), type: sendLiteralLine, draft: typeUnsent };

export interface NoteDeps {
  agentPane(dir: string): Promise<string | null>;
  blocker(paneId: string): Promise<string | null>;
  send(paneId: string, text: string): Promise<{ ok: true } | Failure>;
  open(name: unknown, session: string | null): Promise<Opened>;
  type(paneId: string, text: string): Promise<void>;
}

/** A live agent pane in `dir`, the focused one first; null when the project has none. */
export async function agentPaneIn(panes: PaneInfo[], dir: string): Promise<string | null> {
  const cands = panes.filter((p) => insideOf(p.cwd, dir) && (agentOf(p.command) || p.command === "nvim" || p.focused)).sort((a, b) => Number(b.focused) - Number(a.focused));
  for (const p of cands) {
    const r = await resolve(p.paneId); // resolve sees the omp nested in an nvim :terminal, which the command alone hides
    if (!("ok" in r) && r.agent) return p.paneId;
  }
  return null;
}

/** Why a typed note would go somewhere other than the agent's message box; null when the pane is clear to type into. */
export async function noteBlocker(paneId: string): Promise<string | null> {
  const r: Resolved | Failure = await resolve(paneId);
  if ("ok" in r) return r.error;
  if (!r.agent) return "That pane runs no agent.";
  const approval = APPROVAL_AGENTS.has(r.agent) ? await approvalOf(await look(r, 60), () => look(r, DEEP_LINES)) : null;
  if (approval?.kind === "numbered" || approval?.kind === "buttons") return "The agent there is asking something: open the pane to answer it.";
  const ask = approval || (r.agent !== "omp" && r.agent !== "claude") ? null : await currentAsk(r);
  if (ask?.form.fields.length || ask?.form.deck) return "The agent there has a form open: answer it in the pane.";
  return null;
}

/** A list typed as one message: bullets drop, lines number, so the agent reads the issues in order. */
export function formatIssueNote(text: string): string {
  const lines = text.replace(/\r\n?/g, "\n").split("\n").map((l) => l.replace(/^\s*[-*•]\s+/, "").trim()).filter(Boolean);
  if (lines.length < 2) return lines[0] ?? "";
  return lines.map((l, i) => `${i + 1}) ${l}`).join(" ");
}

const realNote: NoteDeps = {
  agentPane: async (dir) => agentPaneIn(await listPanes(), dir),
  blocker: noteBlocker,
  send: sendText,
  open: (name, session) => openProject(projectsRoot(), name, session),
  type: sendLiteralLine,
};

export async function handleProjects(req: Request, url: URL, token: string | null, deps: ProjectDeps = real, note: NoteDeps = realNote): Promise<Response | null> {
  if (url.pathname === "/api/projects" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, projects: await projectList(), opens: await openTarget() });
  }
  if (url.pathname === "/api/projects/open" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = (await req.json().catch(() => ({}))) as { name?: unknown; agent?: unknown; draft?: unknown };
    if (body.agent !== undefined && !isLaunchAgent(body.agent)) return Response.json({ ok: false, error: "Unknown agent." }, { status: 400 });
    // Typed without Enter, so one line only: a newline would run every line before the last.
    if (body.draft !== undefined && (typeof body.draft !== "string" || !body.draft || body.draft.length > MAX_LINE_CHARS || /[\r\n]/.test(body.draft))) return Response.json({ ok: false, error: `A draft is one line of 1-${MAX_LINE_CHARS} characters.` }, { status: 400 });
    const opened = await deps.open(body.name, await pickSession());
    if (!opened.ok) return Response.json({ ok: false, error: opened.error }, { status: opened.status });
    // The new shell reads what is typed once it starts, as resuming a session relies on.
    if (body.agent !== undefined) await deps.type(opened.paneId, LAUNCH_AGENTS[body.agent]);
    if (body.draft !== undefined) await deps.draft(opened.paneId, body.draft as string);
    return Response.json({ ok: true, paneId: opened.paneId, ...(body.agent !== undefined && { agent: body.agent }) });
  }
  if (url.pathname === "/api/projects/note" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = (await req.json().catch(() => ({}))) as { name?: unknown; text?: unknown };
    if (!isProjectPath(body.name)) return Response.json({ ok: false, error: "Not a project name." }, { status: 400 });
    const text = typeof body.text === "string" ? body.text.replace(/\r\n?/g, "\n").trim() : "";
    if (!text || text.length > MAX_LINE_CHARS) return Response.json({ ok: false, error: `Text must be 1-${MAX_LINE_CHARS} characters.` }, { status: 400 });
    const paneId = await note.agentPane(join(projectsRoot(), body.name));
    if (paneId) {
      const blocked = await note.blocker(paneId);
      if (blocked) return Response.json({ ok: true, paneId, sent: false, reason: blocked });
      const sent = await note.send(paneId, formatIssueNote(text));
      if ("ok" in sent && !sent.ok) return Response.json({ ok: false, error: sent.error }, { status: sent.status });
      return Response.json({ ok: true, paneId, sent: true });
    }
    const opened = await note.open(body.name, await pickSession());
    if (!opened.ok) return Response.json({ ok: false, error: opened.error }, { status: opened.status });
    await note.type(opened.paneId, LAUNCH_AGENTS.omp);
    return Response.json({ ok: true, paneId: opened.paneId, sent: false, reason: "Started an agent there; your note waits in its input box." });
  }
  return null;
}
