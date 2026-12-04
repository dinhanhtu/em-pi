// POST /api/em/tasks/status {project, id, status} sets one task's status on that project's board.
// GET /api/em/tasks/detail?project=&id= reads one task in full; POST /api/em/tasks/note {project, id, note} adds a note to it.
// GET /api/em/tasks?status=&project=: one project's tasks, or project=all for every project that has a task board.
// The project must be one of the listed folders; anything else falls back to the first, so a request cannot name a path.

import { isAuthed, requireWrite } from "./auth.ts";
import { addTaskNote, getTaskDetail, isTaskId, listAllTasks, listEmTasks, MAX_NOTE, SETTABLE, setTaskStatus, taskProjects } from "./emtasks.ts";

const fail = (status: number, error: string): Response => Response.json({ ok: false, error }, { status });

export async function handleTasks(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/em/tasks/status" && req.method === "POST") return setStatus(req, token);
  if (url.pathname === "/api/em/tasks/note" && req.method === "POST") return addNote(req, token);
  if (url.pathname === "/api/em/tasks/detail" && req.method === "GET") return detail(req, url, token);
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

async function setStatus(req: Request, token: string | null): Promise<Response> {
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { project?: unknown; id?: unknown; status?: unknown };
  if (typeof body.project !== "string" || !taskProjects().includes(body.project)) return fail(400, "project is not one with a task board");
  if (!isTaskId(body.id)) return fail(400, "id is not a task id");
  if (typeof body.status !== "string" || !SETTABLE.includes(body.status as (typeof SETTABLE)[number])) return fail(400, `status must be one of ${SETTABLE.join(", ")}`);
  try {
    await setTaskStatus(body.project, body.id, body.status);
    return Response.json({ ok: true });
  } catch (err) {
    return fail(502, (err as Error).message);
  }
}

async function addNote(req: Request, token: string | null): Promise<Response> {
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const body = (await req.json().catch(() => ({}))) as { project?: unknown; id?: unknown; note?: unknown };
  if (typeof body.project !== "string" || !taskProjects().includes(body.project)) return fail(400, "project is not one with a task board");
  if (!isTaskId(body.id)) return fail(400, "id is not a task id");
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (!note || note.length > MAX_NOTE) return fail(400, `note must be 1 to ${MAX_NOTE} characters`);
  try {
    await addTaskNote(body.project, body.id, note);
    return Response.json({ ok: true });
  } catch (err) {
    return fail(502, (err as Error).message);
  }
}

async function detail(req: Request, url: URL, token: string | null): Promise<Response> {
  if (!isAuthed(req, token)) return fail(401, "unauthorized");
  const project = url.searchParams.get("project") ?? "";
  const id = url.searchParams.get("id");
  if (!taskProjects().includes(project)) return fail(400, "project is not one with a task board");
  if (!isTaskId(id)) return fail(400, "id is not a task id");
  try {
    return Response.json({ ok: true, task: await getTaskDetail(project, id) });
  } catch (err) {
    return fail(502, (err as Error).message);
  }
}
