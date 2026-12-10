// GET /api/snippets lists them; POST adds {text, project?}; PUT /api/snippets/<id> changes {text, project?} (project null: all
// projects); DELETE /api/snippets/<id> removes one; POST /api/snippets/move {id, by: -1 | 1 | "top"} moves one place or to the top.

import { isAuthed, requireWrite } from "./auth.ts";
import { MAX_SNIPPETS, MAX_TEXT, parseProject, parseText, snippets } from "./snippets.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleSnippets(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/snippets(?:\/([A-Za-z0-9-]{1,40}))?$/);
  if (!m) return null;
  const id = m[1];
  if (req.method === "GET" && !id) {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    return Response.json({ ok: true, snippets: snippets().list() });
  }
  if (id === "move" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const { id: target, by } = ((await req.json().catch(() => null)) ?? {}) as { id?: unknown; by?: unknown };
    if (typeof target !== "string" || (by !== -1 && by !== 1 && by !== "top")) return fail(400, 'Give an id and by: -1, 1 or "top".');
    return snippets().move(target, by) ? Response.json({ ok: true, snippets: snippets().list() }) : fail(409, "It cannot move that way.");
  }
  const ok = id ? req.method === "PUT" || req.method === "DELETE" : req.method === "POST";
  if (!ok) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (req.method === "DELETE") return snippets().remove(id!) ? Response.json({ ok: true }) : fail(404, "No such snippet.");
  const body = await req.json().catch(() => null);
  const text = parseText(body);
  if (text === null) return fail(400, `A snippet is 1 to ${MAX_TEXT} characters.`);
  if (!id) {
    const added = snippets().add(text, parseProject(body));
    return added ? Response.json({ ok: true, snippet: added }) : fail(409, `At most ${MAX_SNIPPETS} snippets: remove some first.`);
  }
  const edited = snippets().edit(id, text, parseProject(body));
  return edited ? Response.json({ ok: true, snippet: edited }) : fail(404, "No such snippet.");
}
