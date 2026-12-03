// Images pasted into Claude Code sessions are base64 inside the session file. Transcript
// entries point at them by line uuid and position; this route decodes one on demand, and
// only if the bytes really are a raster image.

import { requireWrite } from "./auth.ts";
import { sniffImage } from "./blobs.ts";
import { listImages } from "./claude-transcript.ts";
import { findClaudeSession } from "./claude-sessions.ts";
import { parseChildId } from "./claude-subagents.ts";
import { UUID_RE } from "./sessions.ts";

const ROUTE = /^\/api\/sessions\/([^/]+)\/images\/([^/]+)\/(\d{1,3})$/;
const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/** The user line carrying `uuid`. Streams the file line by line, so a session full of images never sits in memory. */
async function lineOf(file: string, uuid: string): Promise<string | null> {
  const needle = `"uuid":"${uuid}"`;
  const decoder = new TextDecoder();
  let rest = "";
  const wanted = (line: string) => line.includes(needle) && line.includes('"type":"user"');
  for await (const chunk of Bun.file(file).stream()) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop() ?? "";
    const hit = lines.find(wanted);
    if (hit) return hit;
  }
  return wanted(rest) ? rest : null;
}

/** Null means the path is not an image route. */
export async function handleClaudeImage(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(ROUTE);
  if (!m || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const [, sessionId, uuid, n] = m as unknown as [string, string, string, string];
  if ((!UUID_RE.test(sessionId) && !parseChildId(sessionId)) || !UUID_RE.test(uuid)) return fail(400, "Bad id.");
  const session = findClaudeSession(sessionId);
  if (!session) return fail(404, "Session not found.");
  const line = await lineOf(session.file, uuid);
  if (!line) return fail(404, "Message not found.");
  let content: unknown;
  try {
    content = (JSON.parse(line) as { message?: { content?: unknown } }).message?.content;
  } catch {
    return fail(404, "Message not found.");
  }
  const data = listImages(content)[Number(n)];
  if (!data) return fail(404, "Image not found.");
  const bytes = Buffer.from(data, "base64");
  const type = sniffImage(bytes.subarray(0, 12));
  if (!type) return fail(415, "Not an image.");
  return new Response(bytes, { headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400, immutable" } });
}
