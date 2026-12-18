// GET /api/monitor -> the day as it stands: panes by project, boards, the issues that need the person (monitor.ts).
// GET /api/monitor/plan -> {settings, plan, status}: the saved plan for the next work day and whether one is being written.
// POST /api/monitor/plan -> starts writing a plan now (a model call, so it needs write access); the phone polls the GET.
// POST /api/monitor/settings {enabled, time, tz, notify, model}: when the plan is written each day and whether it notifies.
// POST /api/monitor/panes {paneIds: string[] | null}: the panes the plan is for (null: all); the daily plan and Plan now both use it.

import { isAuthed, requireWrite } from "./auth.ts";
import { gatherMonitor } from "./monitor.ts";
import { parsePlanSettings, planService } from "./monitor-plan.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleMonitor(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/monitor" && req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const { open: _open, ...rest } = await gatherMonitor();
    return Response.json({ ok: true, ...rest, openTasks: _open.length });
  }
  if (url.pathname === "/api/monitor/plan") {
    if (req.method === "GET") return isAuthed(req, token) ? Response.json({ ok: true, ...planService().get() }) : fail(401, "unauthorized");
    if (req.method !== "POST") return null;
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const started = planService().get().status.state !== "working";
    if (started) void planService().generate(false);
    return Response.json({ ok: true, started });
  }
  if (url.pathname === "/api/monitor/settings" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const input = parsePlanSettings(await req.json().catch(() => null));
    if (!input) return fail(400, "Give a time as HH:MM, a time zone, on or off for the plan and its notification, and a model name omp knows (or none).");
    return Response.json({ ok: true, settings: planService().save(input) });
  }
  if (url.pathname === "/api/monitor/panes" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = (await req.json().catch(() => null)) as { paneIds?: unknown } | null;
    const ids = body?.paneIds;
    if (ids !== null && !(Array.isArray(ids) && ids.length <= 200 && ids.every((x) => typeof x === "string" && x.length > 0 && x.length <= 80))) return fail(400, "Give paneIds as a list of pane ids, or null for every pane.");
    planService().setPanes(ids);
    return Response.json({ ok: true });
  }
  return null;
}
