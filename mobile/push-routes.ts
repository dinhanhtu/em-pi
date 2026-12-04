// POST /api/push/prefs {endpoint[, prefs]}: a device's notification settings. With `prefs` it saves them; either way it
// answers with what is stored (everything on, no quiet hours, until the device chooses).

import { requireWrite } from "./auth.ts";
import { parsePrefs } from "./push-prefs.ts";
import type { SubscriptionStore } from "./push.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handlePrefs(req: Request, url: URL, token: string | null, store: SubscriptionStore): Promise<Response | null> {
  if (url.pathname !== "/api/push/prefs" || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown; prefs?: unknown } | null;
  if (typeof body?.endpoint !== "string" || body.endpoint.length > 2048) return fail(400, "endpoint is required.");
  if (body.prefs !== undefined) {
    const prefs = parsePrefs(body.prefs);
    if (!prefs) return fail(400, "Not a valid set of notification settings.");
    if (!store.setPrefs(body.endpoint, prefs)) return fail(404, "This device is not subscribed to notifications.");
  }
  const prefs = store.prefs(body.endpoint);
  return prefs ? Response.json({ ok: true, prefs }) : fail(404, "This device is not subscribed to notifications.");
}
