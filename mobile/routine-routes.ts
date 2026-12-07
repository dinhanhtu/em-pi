// GET  /api/routines                    -> {ok:true, runs:[latest run per routine], known:[routines defined], bad:[files that failed to load]}
// POST /api/routines/:name/run|retry|stop|pause|resume {hold?:"12h"|"1d"|"7d"} -> {ok:true} (starts `em routine ...` in the background)
// GET /api/routine-file?file=<path from the list> -> {ok:true, yaml}; PUT /api/routine-file {file, yaml}: validates with `em`, then saves;
// POST /api/routines/new {name, example:"jira-triage"|"task-board"} or {name, yaml} -> {ok:true, file}: a new routine from an example, or from text em accepts.
// POST /api/routines/draft {instruction, yaml?, name?} -> {ok:true, id}: an omp writes (or changes) a routine from plain words, saving nothing;
// GET /api/routines/draft/:id -> {ok:true, state:"working"|"done"|"failed", yaml?, summary?, problem?, error?} (routine-draft.ts).
// GET /api/routines/:name/output?key=<run key> -> {ok:true, steps:[{id, status, text, truncated}]}: what a run's steps printed (routine-output.ts).
// Starting and editing need the dashboard token; reading the list needs auth.

import { isAuthed, requireWrite } from "./auth.ts";
import { forgetKnownRoutines, knownRoutines, listUnavailable } from "./routine-known.ts";
import { clearRuns } from "./routine-clear.ts";
import { runOutput } from "./routine-output.ts";
import { draftState, startDraft } from "./routine-draft.ts";
import { checkRoutineFile, createRoutine, deleteRoutineFile, removedRoutines, restoreRoutine, readRoutineFile, saveRoutineFile, type Done } from "./routine-files.ts";
import { type Action, listRoutineRuns, routineHistory, startRoutine } from "./routine-runs.ts";

const reply = (r: Done<object>): Response => (r.ok ? Response.json(r) : Response.json({ ok: false, error: r.error }, { status: r.status }));

export async function handleRoutines(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/routines" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const known = await knownRoutines();
    return Response.json({ ok: true, runs: listRoutineRuns(), known: known.routines, bad: known.errors, removed: await removedRoutines(), listed: !listUnavailable(known) });
  }
  const past = url.pathname.match(/^\/api\/routines\/([^/]+)\/runs$/);
  if (past && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, runs: routineHistory(decodeURIComponent(past[1]!)) });
  }
  if (past && req.method === "DELETE") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    return reply(await clearRuns(decodeURIComponent(past[1]!)));
  }
  const drafted = url.pathname.match(/^\/api\/routines\/draft\/([\w-]+)$/);
  if (drafted && req.method === "GET") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const d = draftState(drafted[1]!);
    return d ? Response.json({ ok: true, state: d.state, yaml: d.yaml, summary: d.summary, problem: d.problem, error: d.error }) : Response.json({ ok: false, error: "No such draft." }, { status: 404 });
  }
  if (url.pathname === "/api/routines/draft" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const b = (await req.json().catch(() => null)) as { instruction?: unknown; yaml?: unknown; name?: unknown } | null;
    if (typeof b?.instruction !== "string") return Response.json({ ok: false, error: "Describe what the routine should do." }, { status: 400 });
    return reply(startDraft(b.instruction, typeof b.yaml === "string" ? b.yaml : null, typeof b.name === "string" ? b.name : null));
  }
  if (url.pathname === "/api/routine-file" || url.pathname === "/api/routine-file/check" || url.pathname === "/api/routines/restore" || url.pathname === "/api/routines/new") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    if (url.pathname === "/api/routine-file" && req.method === "GET") return reply(await readRoutineFile(url.searchParams.get("file") ?? ""));
    if (url.pathname === "/api/routine-file" && req.method === "DELETE") return reply(await deleteRoutineFile(url.searchParams.get("file") ?? ""));
    const body = (await req.json().catch(() => null)) as { file?: unknown; yaml?: unknown; name?: unknown; example?: unknown } | null;
    if (url.pathname === "/api/routine-file" && req.method === "PUT") {
      return typeof body?.file === "string" && typeof body.yaml === "string" ? reply(await saveRoutineFile(body.file, body.yaml)) : Response.json({ ok: false, error: "Send the file and its text." }, { status: 400 });
    }
    if (url.pathname === "/api/routine-file/check" && req.method === "POST") {
      return typeof body?.file === "string" && typeof body.yaml === "string" ? reply(await checkRoutineFile(body.file, body.yaml)) : Response.json({ ok: false, error: "Send the file and its text." }, { status: 400 });
    }
    if (url.pathname === "/api/routines/restore" && req.method === "POST") {
      return typeof body?.file === "string" ? reply(await restoreRoutine(body.file)) : Response.json({ ok: false, error: "Send the file." }, { status: 400 });
    }
    if (url.pathname === "/api/routines/new" && req.method === "POST") {
      const from = typeof body?.yaml === "string" ? { yaml: body.yaml } : typeof body?.example === "string" ? { example: body.example } : null;
      return typeof body?.name === "string" && from ? reply(await createRoutine(body.name, from)) : Response.json({ ok: false, error: "Send a name and an example or the text." }, { status: 400 });
    }
    return null;
  }
  const out = url.pathname.match(/^\/api\/routines\/([^/]+)\/output$/);
  if (out && req.method === "GET") {
    const denied = requireWrite(req, token); // an agent's output can hold anything it read: as guarded as the files
    if (denied) return denied;
    const steps = runOutput(decodeURIComponent(out[1]!), url.searchParams.get("key") ?? "");
    return steps ? Response.json({ ok: true, steps }) : Response.json({ ok: false, error: "No such run." }, { status: 404 });
  }
  const m = url.pathname.match(/^\/api\/routines\/([^/]+)\/(run|retry|stop|pause|resume)$/);
  if (m && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = m[2] === "pause" ? await req.json().catch(() => null) as { hold?: unknown } | null : null;
    const hold = typeof body?.hold === "string" ? body.hold : undefined;
    const r = startRoutine(m[2] as Action, decodeURIComponent(m[1]!), hold);
    if (r.ok) forgetKnownRoutines(); // the card should show the change on its next look, not after the cache runs out
    return r.ok ? Response.json({ ok: true }) : Response.json({ ok: false, error: r.error }, { status: r.status });
  }
  return null;
}
