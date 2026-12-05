// GET /api/projects lists the project folders; POST /api/projects/open {name, agent?} opens one in a new tmux window and, with
// an agent ("omp", "claude" or "agy"), starts it there with the same command as the pane's open-an-agent buttons.

import { isAuthed, requireWrite } from "./auth.ts";
import { LAUNCH_AGENTS, isLaunchAgent } from "./launch.ts";
import { openProject, pickSession, projectList, projectsRoot, type Opened } from "./projects.ts";
import { sendLiteralLine } from "./tmux.ts";

export interface ProjectDeps {
  open(name: unknown, session: string | null): Promise<Opened>;
  type(paneId: string, text: string): Promise<void>;
}
const real: ProjectDeps = { open: (name, session) => openProject(projectsRoot(), name, session), type: sendLiteralLine };

export async function handleProjects(req: Request, url: URL, token: string | null, deps: ProjectDeps = real): Promise<Response | null> {
  if (url.pathname === "/api/projects" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, projects: await projectList() });
  }
  if (url.pathname === "/api/projects/open" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = (await req.json().catch(() => ({}))) as { name?: unknown; agent?: unknown };
    if (body.agent !== undefined && !isLaunchAgent(body.agent)) return Response.json({ ok: false, error: "Unknown agent." }, { status: 400 });
    const opened = await deps.open(body.name, await pickSession());
    if (!opened.ok) return Response.json({ ok: false, error: opened.error }, { status: opened.status });
    // The new shell reads what is typed once it starts, as resuming a session relies on.
    if (body.agent !== undefined) await deps.type(opened.paneId, LAUNCH_AGENTS[body.agent]);
    return Response.json({ ok: true, paneId: opened.paneId, ...(body.agent !== undefined && { agent: body.agent }) });
  }
  return null;
}
