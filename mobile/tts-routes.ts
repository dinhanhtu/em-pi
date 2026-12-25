// GET /api/tts says whether this host can speak ({ok, available}); POST /api/tts {text} answers with a WAV of it (audio/wav).
// Needs the write token like every route that costs the host something. English is Piper, Vietnamese is VieNeu. See tts.ts.

import { requireWrite } from "./auth.ts";
import { canSpeak, MAX_CHARS, speak, ttsAvailable } from "./tts.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleTts(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/tts") return null;
  if (req.method !== "GET" && req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (req.method === "GET") return Response.json({ ok: true, available: ttsAvailable() });
  if (!ttsAvailable()) return fail(503, "This host has no voice installed (see docs/input/steward.md).");
  const body = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) return fail(400, "text is required.");
  if (text.length > MAX_CHARS) return fail(400, `text is at most ${MAX_CHARS} characters; send it in pieces.`);
  // 501, not 503: this host speaks, just not this language, so the page reads this piece on the device and keeps using the host for the rest.
  if (!canSpeak(text)) return fail(501, "This host has no voice for the language of this text.");
  try {
    // A clip never changes for the same text, so the browser may keep it too.
    return new Response(Bun.file(await speak(text)), { headers: { "content-type": "audio/wav", "cache-control": "private, max-age=86400" } });
  } catch (err) {
    return fail(500, (err as Error).message);
  }
}
