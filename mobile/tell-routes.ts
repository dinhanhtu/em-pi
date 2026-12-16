// POST /api/tell {text, from?, send?} -> {kind: "none" | "self" | "ambiguous" | "match", ...}: a command typed in the steward's box,
// a pane's message box or an agent's own prompt ("tell raspberry to run the tests"). A match names the agent pane and the
// message for it; it is typed into that pane at once when `send` is true or the person turned on "send without asking",
// and otherwise only proposed (sent: false), for the caller to confirm and send with POST /api/panes/<id>/reply.
// A project folder named in full with no agent in it answers kind "start": with `send` or the switch on, omp is started there
// and gets the message once it is ready ({paneId, sent, reason?}); else only proposed, and confirmed by posting again with send: true.
// `from` is the pane the words were typed in: a command that names that pane is not a forward (kind "self").
// GET /api/tell -> {direct}; POST /api/tell {direct} turns "send without asking" on or off (off until the person says).

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { PANE_ID_RE } from "./agents.ts";
import { CONFIG_DIR, isAuthed, requireWrite } from "./auth.ts";
import { replyTo } from "./reply-routes.ts";
import { paneSnapshot } from "./snapshot.ts";
import { resolveTell, type TellPane } from "./tell.ts";
import { resolveProjectTell, startAndTell } from "./tell-start.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export class TellStore {
  private cur: boolean | null = null;
  constructor(private readonly file = join(CONFIG_DIR, "tell.json")) {}

  direct(): boolean {
    if (this.cur === null) {
      try {
        const saved: { direct?: unknown } = JSON.parse(readFileSync(this.file, "utf8"));
        this.cur = saved.direct === true;
      } catch {
        this.cur = false;
      }
    }
    return this.cur;
  }

  set(direct: boolean): void {
    this.cur = direct;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(`${this.file}.tmp`, JSON.stringify({ direct }), { mode: 0o600 });
    renameSync(`${this.file}.tmp`, this.file);
  }
}

let store: TellStore | null = null;
export const tellStore = (): TellStore => (store ??= new TellStore());

async function agentPanes(): Promise<TellPane[]> {
  return (await paneSnapshot()).filter((p) => p.agent !== null).map((p) => {
    const folder = p.cwd.split("/").filter(Boolean).pop() ?? "";
    return { paneId: p.paneId, name: p.name || folder || p.target, folder };
  });
}

export async function handleTell(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/tell") return null;
  if (req.method === "GET") return isAuthed(req, token) ? Response.json({ ok: true, direct: tellStore().direct() }) : fail(401, "unauthorized");
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { text?: unknown; from?: unknown; send?: unknown; direct?: unknown } | null;
  if (typeof body?.direct === "boolean") {
    tellStore().set(body.direct);
    return Response.json({ ok: true, direct: body.direct });
  }
  const text = typeof body?.text === "string" ? body.text.replace(/\r\n?/g, "\n").trim() : "";
  const from = typeof body?.from === "string" && PANE_ID_RE.test(body.from) ? body.from : undefined;
  if (!text) return fail(400, "Say what to pass on.");
  const direct = body?.send === true || tellStore().direct();
  const found = resolveTell(text, await agentPanes(), from);
  if (found.kind === "match") return forward(found.pane, found.text, direct);
  if (found.kind !== "none") return Response.json({ ok: true, ...(found.kind === "ambiguous" ? found : { kind: found.kind }) });
  // No agent pane by that name: a project folder named in full either has an agent in it, or omp would be started there.
  const project = await resolveProjectTell(text, from);
  if (project.kind === "pane") return forward(project.pane, project.text, direct);
  if (project.kind !== "start") return Response.json({ ok: true, kind: project.kind });
  const base = { ok: true, kind: "start", project: project.project, text: project.text };
  if (!direct) return Response.json({ ...base, sent: false });
  const started = await startAndTell(project.project, project.text);
  return started.ok ? Response.json({ ...base, paneId: started.paneId, sent: started.sent, ...(started.reason && { reason: started.reason }) }) : fail(started.status, `${project.project}: ${started.error}`);
}

async function forward(pane: TellPane, text: string, direct: boolean): Promise<Response> {
  const base = { ok: true, kind: "match", paneId: pane.paneId, name: pane.name, text };
  if (!direct) return Response.json({ ...base, sent: false });
  const done = await replyTo(pane.paneId, text);
  return done.ok ? Response.json({ ...base, sent: true }) : fail(done.status, `${pane.name}: ${done.error}`);
}
