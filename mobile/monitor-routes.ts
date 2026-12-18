// GET /api/monitor -> the day as it stands: panes by project, boards, the issues that need the person (monitor.ts).
// GET /api/monitor/plan -> {settings, plan, status, auto}: the saved plan for the next work day, whether one is being written, and the automatic run (monitor-auto.ts: {state: off|planning|running|stopped|done, stage, message}).
// POST /api/monitor/auto {action: "start" | "stop"}: Auto mode. Start writes a plan sized to the quota left and types it into the open panes stage by stage; it stops and notifies when a pane waits or an account is under 20 %. Stop ends the run.
// POST /api/monitor/plan -> starts writing a plan now (a model call, so it needs write access); the phone polls the GET.
// POST /api/monitor/settings {enabled, time, tz, notify, model}: when the plan is written each day and whether it notifies.
// POST /api/monitor/plan/discuss {message}: asks the model about the plan (a model call, so write access); it answers in the plan's `chat` and may revise the lines. The phone polls the GET.
// POST /api/monitor/plan/line {index, stage?, paneId?}: the person's own edit of one line: its stage (lines of one stage may run at the same time) or its pane (null: none).
// POST /api/monitor/panes {paneIds: string[] | null}: the panes the plan is for (null: all); the daily plan and Plan now both use it.

import { isAuthed, requireWrite } from "./auth.ts";
import { gatherMonitor } from "./monitor.ts";
import { autoRunner } from "./monitor-auto.ts";
import { MAX_MESSAGE, parsePlanSettings, planService } from "./monitor-plan.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleMonitor(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/monitor" && req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const { open: _open, ...rest } = await gatherMonitor();
    return Response.json({ ok: true, ...rest, openTasks: _open.length });
  }
  if (url.pathname === "/api/monitor/plan") {
    if (req.method === "GET") return isAuthed(req, token) ? Response.json({ ok: true, ...planService().get(), auto: autoRunner().get() }) : fail(401, "unauthorized");
    if (req.method !== "POST") return null;
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const started = planService().get().status.state !== "working";
    if (started) void planService().generate(false);
    return Response.json({ ok: true, started });
  }
  if (url.pathname === "/api/monitor/auto" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const action = ((await req.json().catch(() => null)) as { action?: unknown } | null)?.action;
    if (action !== "start" && action !== "stop") return fail(400, "Give action as start or stop.");
    const auto = autoRunner();
    if (action === "stop") {
      await auto.halt();
      return Response.json({ ok: true, auto: auto.get() });
    }
    if (planService().get().status.state === "working") return fail(409, "A plan is being written: wait for it.");
    if (["planning", "running"].includes(auto.get().state)) return fail(409, "A run is going already.");
    void auto.start();
    return Response.json({ ok: true, auto: auto.get() });
  }
  if (url.pathname === "/api/monitor/settings" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const input = parsePlanSettings(await req.json().catch(() => null));
    if (!input) return fail(400, "Give a time as HH:MM, a time zone, on or off for the plan and its notification, and a model name omp knows (or none).");
    return Response.json({ ok: true, settings: planService().save(input) });
  }
  if (url.pathname === "/api/monitor/plan/discuss" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const message = ((await req.json().catch(() => null)) as { message?: unknown } | null)?.message;
    if (typeof message !== "string" || !message.trim() || message.length > MAX_MESSAGE) return fail(400, `Write what you want changed, in up to ${MAX_MESSAGE} characters.`);
    const svc = planService();
    if (!svc.get().plan) return fail(409, "Write a plan first, then talk about it.");
    const started = svc.get().status.state !== "working";
    if (started) void svc.discuss(message.trim());
    return Response.json({ ok: true, started });
  }
  if (url.pathname === "/api/monitor/plan/line" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const b = (await req.json().catch(() => null)) as { index?: unknown; stage?: unknown; paneId?: unknown; skip?: unknown } | null;
    const okPane = b?.paneId === undefined || b.paneId === null || (typeof b.paneId === "string" && b.paneId.length > 0 && b.paneId.length <= 80);
    if (!b || !Number.isInteger(b.index) || (b.index as number) < 0 || !okPane || (b.stage !== undefined && !Number.isInteger(b.stage)) || (b.skip !== undefined && typeof b.skip !== "boolean") || (b.stage === undefined && b.paneId === undefined && b.skip === undefined)) return fail(400, "Give the line's index and a stage, a pane or skip.");
    const err = await planService().editLine(b.index as number, { stage: b.stage as number | undefined, paneId: b.paneId as string | null | undefined, skip: b.skip as boolean | undefined });
    return err ? fail(409, err) : Response.json({ ok: true });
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
