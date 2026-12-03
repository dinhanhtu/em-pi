// GET /api/projects lists the project folders; POST /api/projects/open {name} opens one in a new tmux window.

import { isAuthed, requireWrite } from "./auth.ts";
import { openProject, pickSession, projectList, projectsRoot } from "./projects.ts";

export async function handleProjects(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/projects" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, projects: await projectList() });
  }
  if (url.pathname === "/api/projects/open" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = (await req.json().catch(() => ({}))) as { name?: unknown };
    const { status, ...opened } = { status: 200, ...(await openProject(projectsRoot(), body.name, await pickSession())) };
    return Response.json(opened, { status: opened.ok ? 200 : status });
  }
  return null;
}
