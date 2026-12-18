// GET  /api/routines                    -> {ok:true, runs:[latest run per routine], known:[routines defined], bad:[files that failed to load]}
// POST /api/routines/:name/run|retry|stop|pause|resume {hold?:"12h"|"1d"|"7d"} -> {ok:true} (starts `em routine ...` in the background;
//   stop waits for em and adds `note`, em's own line: it says whether the run closed at once or the tick was only asked to end it)
// POST /api/routines/:name/option {key, value} -> {ok:true}: picks one of the choices the routine file declares (routine-option.ts).
// GET /api/routine-file?file=<path from the list> -> {ok:true, yaml}; PUT /api/routine-file {file, yaml}: validates with `em`, then saves;
// POST /api/routines/new {name, yaml, project?} -> {ok:true, file}: a new routine from text em accepts, in the personal folder or a project's.
// GET /api/routines/projects -> {ok:true, current (the folder em always reads), projects, candidates}; POST {folder} adds a project folder, DELETE ?folder= takes it off (routine-projects.ts).
// POST /api/routines/draft {instruction, yaml?, name?, project?} -> {ok:true, id}: an omp writes (or changes) a routine from plain words, saving nothing;
// GET /api/routines/models -> {ok:true, models:[names omp accepts on --model]} (routine-models.ts); a draft may carry {model}.
// GET /api/routines/draft/:id -> {ok:true, state:"working"|"done"|"failed", yaml?, summary?, problem?, error?} (routine-draft.ts).
// GET /api/routines/:name/runs -> {ok:true, runs:[the run plus usage:{input, output, cache, cost}|null]}: past runs; usage is what omp logged for the run's sessions while it ran (routine-usage.ts).
// GET /api/routines/:name/output?key=<run key> -> {ok:true, steps:[{id, status, text, truncated}]}: what a run's steps printed (routine-output.ts).
// GET /api/routines/:name/sessions?key=<run key> -> {ok:true, sessions:[{step, status, id, title, needsYou}]}: the agent sessions its steps started (routine-sessions.ts).
// GET /api/routines/:name/git -> {ok:true, git:{branch, head, changed, ahead, behind, files:[{path, letter}], remote}|null}: where the routine's project stands in git, new files included (routine-git.ts).
// GET /api/routines/:name/git/diff?path= -> {ok:true, diff, truncated}: one changed file against HEAD, as a commit of everything would take it.
// Starting and editing need the dashboard token; reading the list needs auth.

import { isAuthed, requireWrite } from "./auth.ts";
import { forgetKnownRoutines, knownRoutines, listUnavailable } from "./routine-known.ts";
import { routineDiff, routineGit } from "./routine-git.ts";
import { clearRuns } from "./routine-clear.ts";
import { agyModels, ompModels } from "./routine-models.ts";
import { setRoutineOption } from "./routine-option.ts";
import { runOutput } from "./routine-output.ts";
import { runSessions } from "./routine-sessions.ts";
import { draftState, startDraft } from "./routine-draft.ts";
import { addProject, projectChoices, removeProject } from "./routine-projects.ts";
import { checkRoutineFile, createRoutine, deleteRoutineFile, readRoutineFile, saveRoutineFile, type Done } from "./routine-files.ts";
import { withPrevious } from "./routine-previous.ts";
import { type Action, listRoutineRuns, routineHistory, startRoutine } from "./routine-runs.ts";
import { runSessionIds, runUsage } from "./routine-usage.ts";
import { refreshStats } from "./stats.ts";

const reply = (r: Done<object>): Response => (r.ok ? Response.json(r) : Response.json({ ok: false, error: r.error }, { status: r.status }));

export async function handleRoutines(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/routines" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const known = await knownRoutines();
    return Response.json({ ok: true, runs: withPrevious(listRoutineRuns()), known: known.routines, bad: known.errors, listed: !listUnavailable(known) });
  }
  if (url.pathname === "/api/routines/projects") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    if (req.method === "GET") return Response.json({ ok: true, ...(await projectChoices()) });
    if (req.method === "DELETE") return reply(await removeProject(url.searchParams.get("folder") ?? ""));
    if (req.method === "POST") {
      const b = (await req.json().catch(() => null)) as { folder?: unknown } | null;
      return reply(await addProject(typeof b?.folder === "string" ? b.folder : ""));
    }
    return null;
  }
  const past = url.pathname.match(/^\/api\/routines\/([^/]+)\/runs$/);
  if (past && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const name = decodeURIComponent(past[1]!);
    await refreshStats(1500); // at most once a minute; the runs are new, so their messages may not be in omp's stats yet
    return Response.json({ ok: true, runs: routineHistory(name).map((r) => ({ ...r, usage: runUsage(runSessionIds(name, r.key), r.started, r.finished) })) });
  }
  if (past && req.method === "DELETE") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    return reply(await clearRuns(decodeURIComponent(past[1]!)));
  }
  const diffOf = url.pathname.match(/^\/api\/routines\/([^/]+)\/git\/diff$/);
  if (diffOf && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const d = await routineDiff(decodeURIComponent(diffOf[1]!), url.searchParams.get("path") ?? "");
    return d ? Response.json({ ok: true, ...d }) : Response.json({ ok: false, error: "That file has no changes any more." }, { status: 404 });
  }
  const gitOf = url.pathname.match(/^\/api\/routines\/([^/]+)\/git$/);
  if (gitOf && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, git: await routineGit(decodeURIComponent(gitOf[1]!)) });
  }
  if (url.pathname === "/api/routines/models" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, models: await ompModels() });
  }
  if (url.pathname === "/api/routines/agy-models" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, models: await agyModels() });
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
    const b = (await req.json().catch(() => null)) as { instruction?: unknown; yaml?: unknown; name?: unknown; project?: unknown; model?: unknown } | null;
    if (typeof b?.instruction !== "string") return Response.json({ ok: false, error: "Describe what the routine should do." }, { status: 400 });
    return reply(startDraft(b.instruction, typeof b.yaml === "string" ? b.yaml : null, typeof b.name === "string" ? b.name : null, typeof b.project === "string" ? b.project : null, typeof b.model === "string" && b.model ? b.model : null));
  }
  if (url.pathname === "/api/routine-file" || url.pathname === "/api/routine-file/check" || url.pathname === "/api/routines/new") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    if (url.pathname === "/api/routine-file" && req.method === "GET") return reply(await readRoutineFile(url.searchParams.get("file") ?? ""));
    if (url.pathname === "/api/routine-file" && req.method === "DELETE") return reply(await deleteRoutineFile(url.searchParams.get("file") ?? ""));
    const body = (await req.json().catch(() => null)) as { file?: unknown; yaml?: unknown; name?: unknown; project?: unknown } | null;
    if (url.pathname === "/api/routine-file" && req.method === "PUT") {
      return typeof body?.file === "string" && typeof body.yaml === "string" ? reply(await saveRoutineFile(body.file, body.yaml)) : Response.json({ ok: false, error: "Send the file and its text." }, { status: 400 });
    }
    if (url.pathname === "/api/routine-file/check" && req.method === "POST") {
      return typeof body?.file === "string" && typeof body.yaml === "string" ? reply(await checkRoutineFile(body.file, body.yaml)) : Response.json({ ok: false, error: "Send the file and its text." }, { status: 400 });
    }
    if (url.pathname === "/api/routines/new" && req.method === "POST") {
      return typeof body?.name === "string" && typeof body.yaml === "string" ? reply(await createRoutine(body.name, body.yaml, typeof body.project === "string" ? body.project : null)) : Response.json({ ok: false, error: "Send a name and the text." }, { status: 400 });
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
  const sess = url.pathname.match(/^\/api\/routines\/([^/]+)\/sessions$/);
  if (sess && req.method === "GET") {
    const denied = requireWrite(req, token); // titles and the commands an agent was refused say what it was doing
    if (denied) return denied;
    const sessions = await runSessions(decodeURIComponent(sess[1]!), url.searchParams.get("key") ?? "");
    return sessions ? Response.json({ ok: true, sessions }) : Response.json({ ok: false, error: "No such run." }, { status: 404 });
  }
  const opt = url.pathname.match(/^\/api\/routines\/([^/]+)\/option$/);
  if (opt && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = await req.json().catch(() => null) as { key?: unknown; value?: unknown } | null;
    return reply(await setRoutineOption(decodeURIComponent(opt[1]!), body?.key, body?.value));
  }
  const m = url.pathname.match(/^\/api\/routines\/([^/]+)\/(run|retry|stop|pause|resume)$/);
  if (m && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = m[2] === "pause" ? await req.json().catch(() => null) as { hold?: unknown } | null : null;
    const hold = typeof body?.hold === "string" ? body.hold : undefined;
    const r = await startRoutine(m[2] as Action, decodeURIComponent(m[1]!), hold);
    if (r.ok) forgetKnownRoutines(); // the card should show the change on its next look, not after the cache runs out
    return r.ok ? Response.json(r.note ? { ok: true, note: r.note } : { ok: true }) : Response.json({ ok: false, error: r.error }, { status: r.status });
  }
  return null;
}
