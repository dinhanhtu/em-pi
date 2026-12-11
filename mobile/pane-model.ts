// POST /api/panes/:id/model: types `/model <name>` into an idle omp or Claude Code pane, so a running agent switches
// model without a restart. Verified with omp: `/model alibaba-token-plan/qwen3.8-max` moved the status line to Qwen3.8
// Max and the context window to 1M at once. agy's slash command is not verified, so its panes are refused.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { notIdle } from "./idle-gate.ts";
import { isModelName } from "./launch.ts";
import { resolve, sendText, type Failure } from "./screen.ts";

export async function paneModel(paneId: string, model: string): Promise<{ ok: true } | Failure> {
  if (!isModelName(model)) return { ok: false, error: "A model name is one shell-safe word (letters, digits, . / : @ _ + -).", status: 400 };
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (r.agent !== "omp" && r.agent !== "claude") return { ok: false, error: "Only an omp or Claude Code pane can change its model from here.", status: 403 };
  const busy = await notIdle(r);
  return busy ?? sendText(paneId, `/model ${model}`);
}

/** One model for several panes at once: moving panes off a spent plan is the same pick repeated per pane, so the list
 *  offers it once. Each pane is tried in turn and answers for itself; a working pane is left alone (409). */
export type PanesModelResult = { paneId: string; ok: true } | { paneId: string; ok: false; error: string; status: number };

export async function panesModel(paneIds: string[], model: string): Promise<PanesModelResult[]> {
  const out: PanesModelResult[] = [];
  for (const paneId of paneIds) {
    const done = await paneModel(paneId, model);
    out.push(done.ok ? { paneId, ok: true } : { paneId, ok: false, error: done.error, status: done.status });
  }
  return out;
}

export async function handlePanesModel(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/panes/model" || req.method !== "POST") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  let body: { model?: unknown; panes?: unknown };
  try {
    body = (await req.json()) as { model?: unknown; panes?: unknown };
  } catch {
    return Response.json({ ok: false, error: "Send {\"model\": \"…\", \"panes\": [\"…\"]}." }, { status: 400 });
  }
  const panes = body.panes;
  if (!Array.isArray(panes) || panes.length === 0 || panes.length > 100 || !panes.every((p): p is string => typeof p === "string" && PANE_ID_RE.test(p)))
    return Response.json({ ok: false, error: "panes must be a list of pane ids." }, { status: 400 });
  const model = typeof body.model === "string" ? body.model.trim() : "";
  if (!isModelName(model)) return Response.json({ ok: false, error: "A model name is one shell-safe word (letters, digits, . / : @ _ + -)." }, { status: 400 });
  return Response.json({ ok: true, results: await panesModel([...new Set(panes)], model) });
}

export async function handlePaneModel(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/model$/);
  if (!m || req.method !== "POST") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return Response.json({ ok: false, error: "Bad pane id." }, { status: 400 });
  let body: { model?: unknown };
  try {
    body = (await req.json()) as { model?: unknown };
  } catch {
    return Response.json({ ok: false, error: "Send {\"model\": \"…\"}." }, { status: 400 });
  }
  const done = await paneModel(paneId, typeof body.model === "string" ? body.model.trim() : "");
  return done.ok ? Response.json({ ok: true }) : Response.json({ ok: false, error: done.error }, { status: done.status });
}