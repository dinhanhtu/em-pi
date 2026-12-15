// plantuml, d2 and dbml have no renderer a phone can load, so a Kroki server draws them (MOBILE_KROKI_URL, e.g. https://kroki.io
// or one you host). Unset, nothing leaves this machine and those fences stay code. The phone never talks to Kroki itself:
// a loopback Kroki is unreachable from it, and the diagram text goes only where the owner configured.
// GET /api/diagram/engines -> {engines}; POST /api/diagram {engine, code} -> {svg}.

import { isAuthed } from "./auth.ts";

export const KROKI_ENGINES = ["plantuml", "d2", "dbml"] as const;
export const MAX_DIAGRAM_CHARS = 100_000;
const MAX_SVG_BYTES = 2_000_000;
const TIMEOUT_MS = 10_000;
// Graphviz-backed engines put a doctype and a generator comment ahead of the <svg>; an HTML error page must not pass for a picture.
const SVG_START = /^(?:\s|<\?xml[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->)*<svg\b/i;

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const isEngine = (v: unknown): v is (typeof KROKI_ENGINES)[number] => typeof v === "string" && (KROKI_ENGINES as readonly string[]).includes(v);

export async function handleDiagram(req: Request, url: URL, token: string | null, base: string | undefined = process.env.MOBILE_KROKI_URL, fetcher: typeof fetch = fetch): Promise<Response | null> {
  const engines = url.pathname === "/api/diagram/engines";
  if (!engines && url.pathname !== "/api/diagram") return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");
  const root = base?.trim().replace(/\/+$/, "");
  if (engines) return req.method === "GET" ? Response.json({ ok: true, engines: root ? KROKI_ENGINES : [] }) : fail(405, "Method not allowed.");
  if (req.method !== "POST") return fail(405, "Method not allowed.");
  if (!root) return fail(501, "No diagram server is configured (MOBILE_KROKI_URL).");
  const body = (await req.json().catch(() => null)) as { engine?: unknown; code?: unknown } | null;
  if (!isEngine(body?.engine)) return fail(400, "Unknown diagram engine.");
  if (typeof body?.code !== "string" || !body.code.trim() || body.code.length > MAX_DIAGRAM_CHARS) return fail(400, "The diagram is empty or too long.");
  try {
    const res = await fetcher(`${root}/${body.engine}/svg`, { method: "POST", headers: { "content-type": "text/plain" }, body: body.code, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const svg = await res.text();
    // Kroki answers a syntax error with a 400 and the parser's message: that text is the reason the picture did not draw.
    if (!res.ok) return fail(422, svg.slice(0, 300) || `The diagram server answered ${res.status}.`);
    if (svg.length > MAX_SVG_BYTES || !SVG_START.test(svg)) return fail(502, "The diagram server did not return a picture.");
    return Response.json({ ok: true, svg });
  } catch (err) {
    return fail(502, `The diagram server is unreachable: ${(err as Error).message}`);
  }
}
