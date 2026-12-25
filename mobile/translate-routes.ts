// POST /api/translate {text, project} -> {vi}: the card's reply in Vietnamese, through the wording
// reply-helper. GET/POST /api/translate/settings read and write which projects show Vietnamese and
// which words they keep in English. A helper that is down never breaks the card: it stays English.

import { isAuthed, requireWrite } from "./auth.ts";
import { loadPrefs, savePrefs, translateReply, type TranslateDeps } from "./translate.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const PROJECT_RE = /^[\w.-]{1,64}$/;

export async function handleTranslate(req: Request, url: URL, token: string | null, deps: TranslateDeps = {}): Promise<Response | null> {
  if (url.pathname === "/api/translate/settings") {
    if (req.method === "GET") {
      if (!isAuthed(req, token)) return fail(401, "unauthorized");
      return Response.json({ ok: true, ...loadPrefs(deps) });
    }
    if (req.method !== "POST") return null;
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const b = (await req.json().catch(() => null)) as { project?: unknown; on?: unknown; words?: unknown } | null;
    if (typeof b?.project !== "string" || !PROJECT_RE.test(b.project)) return fail(400, "Name the project the reply belongs to.");
    if (typeof b.on !== "boolean") return fail(400, "Say whether Vietnamese is on.");
    if (b.words !== undefined && (!Array.isArray(b.words) || b.words.some((w) => typeof w !== "string"))) return fail(400, "The kept words are a list of strings.");
    return Response.json({ ok: true, ...savePrefs(b.project, b.on, b.words as string[] | undefined, deps) });
  }
  if (url.pathname !== "/api/translate" || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const b = (await req.json().catch(() => null)) as { text?: unknown; project?: unknown } | null;
  if (typeof b?.text !== "string") return fail(400, "Give the reply text to translate.");
  const project = typeof b.project === "string" && PROJECT_RE.test(b.project) ? b.project : "";
  const r = await translateReply(b.text, project, deps);
  return r.vi !== undefined ? Response.json({ ok: true, vi: r.vi }) : fail(r.status, r.error ?? "translation failed");
}
