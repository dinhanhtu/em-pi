// GET /api/em/tasks?status=&project=: one project's tasks, or project=all for every project that has a task board.
// The project must be one of the listed folders; anything else falls back to the first, so a request cannot name a path.

import { isAuthed } from "./auth.ts";
import { listAllTasks, listEmTasks, taskProjects } from "./emtasks.ts";

const fail = (status: number, error: string): Response => Response.json({ ok: false, error }, { status });

export async function handleTasks(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/em/tasks" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");
  const status = url.searchParams.get("status") ?? "todo";
  const projects = taskProjects();
  const asked = url.searchParams.get("project");
  const project = asked === "all" ? "all" : projects.includes(asked ?? "") ? asked! : (projects[0] ?? "");
  try {
    if (project === "all") return Response.json({ ok: true, project, projects, ...(await listAllTasks(status, projects)) });
    if (project === "") return Response.json({ ok: true, project, projects, tasks: [], failed: [] });
    return Response.json({ ok: true, project, projects, tasks: await listEmTasks(status, project), failed: [] });
  } catch (err) {
    return fail(502, (err as Error).message);
  }
}
