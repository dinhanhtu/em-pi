// GET /api/transcribe says whether dictation can run here ({available, reason?}); POST /api/transcribe takes a 16 kHz mono
// 16-bit WAV as the raw body and answers {text}.

import { isAuthed, requireWrite } from "./auth.ts";
import { MAX_WAV_BYTES, transcribe, voiceProblem } from "./transcribe.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleTranscribe(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/transcribe") return null;
  if (req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const reason = voiceProblem();
    return Response.json({ ok: true, available: reason === null, ...(reason ? { reason } : {}) });
  }
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_WAV_BYTES) return fail(413, "That clip is too long.");
  const r = await transcribe(new Uint8Array(await req.arrayBuffer()));
  return r.ok ? Response.json({ ok: true, text: r.text }) : fail(r.status, r.error);
}
