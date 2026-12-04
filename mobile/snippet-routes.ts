// GET /api/snippets lists them; POST adds {text}; PUT /api/snippets/<id> changes {text}; DELETE /api/snippets/<id> removes one.

import { isAuthed, requireWrite } from "./auth.ts";
import { MAX_SNIPPETS, MAX_TEXT, parseText, snippets } from "./snippets.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleSnippets(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/snippets(?:\/([A-Za-z0-9-]{1,40}))?$/);
  if (!m) return null;
  const id = m[1];
  if (req.method === "GET" && !id) {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    return Response.json({ ok: true, snippets: snippets().list() });
  }
  const ok = id ? req.method === "PUT" || req.method === "DELETE" : req.method === "POST";
  if (!ok) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (req.method === "DELETE") return snippets().remove(id!) ? Response.json({ ok: true }) : fail(404, "No such snippet.");
  const text = parseText(await req.json().catch(() => null));
  if (text === null) return fail(400, `A snippet is 1 to ${MAX_TEXT} characters.`);
  if (!id) {
    const added = snippets().add(text);
    return added ? Response.json({ ok: true, snippet: added }) : fail(409, `At most ${MAX_SNIPPETS} snippets: remove some first.`);
  }
  const edited = snippets().edit(id, text);
  return edited ? Response.json({ ok: true, snippet: edited }) : fail(404, "No such snippet.");
}
