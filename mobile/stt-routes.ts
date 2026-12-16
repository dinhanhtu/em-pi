// GET /api/stt says which voice engines this host can run ({ok, engines:{whisper,gemini}, default}).
// POST /api/stt?engine=whisper takes a recording as the raw request body and answers with the transcript in the spoken language ({ok, text, engine}).
// Needs the write token: transcribing costs the host a CPU run or a cloud call. See stt.ts.

import { requireWrite } from "./auth.ts";
import { MAX_BYTES, sttEngines, transcribe, type Engine } from "./stt.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/** The engine asked for if this host can run it, else the host's default, else null when none is set up. */
export function pick(url: URL, have: Record<Engine, boolean>): Engine | null {
  const want = url.searchParams.get("engine");
  if (want === "whisper" || want === "gemini") return have[want] ? want : null;
  if (have.whisper) return "whisper";
  if (have.gemini) return "gemini";
  return null;
}

export async function handleStt(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/stt") return null;
  if (req.method !== "GET" && req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const engines = sttEngines();
  if (req.method === "GET") return Response.json({ ok: true, engines, default: engines.whisper ? "whisper" : engines.gemini ? "gemini" : null });
  const engine = pick(url, engines);
  if (!engine) return fail(503, "No speech-to-text is set up on this host (see docs/input/mobile-voice-input.md).");
  const audio = await req.arrayBuffer();
  if (audio.byteLength === 0) return fail(400, "No audio was sent.");
  if (audio.byteLength > MAX_BYTES) return fail(413, "That recording is too long; keep it under a minute or two.");
  try {
    return Response.json({ ok: true, text: await transcribe(audio, engine), engine });
  } catch (err) {
    return fail(500, (err as Error).message);
  }
}
