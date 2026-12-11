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