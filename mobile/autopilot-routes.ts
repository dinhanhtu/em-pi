// GET /api/autopilot -> {ok, settings, active, log}: the switch and what autopilot answered or left for you.
// POST /api/autopilot {minutes?: 0 | 60 | 240 | 720, commit?: boolean, choices?: boolean, skip?: string[], wait?: 0 | 1 | 2 | 5 | 10}: turn it on for that long (0 ends it) or change what it answers; `skip` names the routines (or, as `project:<folder>`, the projects) it never answers for.

import { isAuthed, requireWrite } from "./auth.ts";
import { AUTOPILOT_MINUTES, WAIT_MINUTES, autopilot, autopilotLog, type AutopilotLog, type AutopilotStore } from "./autopilot.ts";
import { isActive } from "./autopilot-rules.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleAutopilot(req: Request, url: URL, token: string | null, store: AutopilotStore = autopilot(), log: AutopilotLog = autopilotLog()): Promise<Response | null> {
  if (url.pathname !== "/api/autopilot") return null;
  const answer = () => Response.json({ ok: true, settings: store.get(), active: isActive(store.get(), Date.now()), log: log.recent() });
  if (req.method === "GET") return isAuthed(req, token) ? answer() : fail(401, "unauthorized");
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const b = (await req.json().catch(() => null)) as { minutes?: unknown; commit?: unknown; choices?: unknown; skip?: unknown; wait?: unknown } | null;
  if (!b) return fail(400, "Send JSON.");
  if (b.minutes !== undefined && b.minutes !== 0 && !(AUTOPILOT_MINUTES as readonly unknown[]).includes(b.minutes)) return fail(400, `Minutes is 0 or one of ${AUTOPILOT_MINUTES.join(", ")}.`);
  if (b.wait !== undefined && !(WAIT_MINUTES as readonly unknown[]).includes(b.wait)) return fail(400, `Wait is one of ${WAIT_MINUTES.join(", ")} minutes.`);
  for (const k of ["commit", "choices"] as const) if (b[k] !== undefined && typeof b[k] !== "boolean") return fail(400, `${k} is true or false.`);
  if (b.skip !== undefined && (!Array.isArray(b.skip) || b.skip.length > 50 || b.skip.some((n) => typeof n !== "string" || !n || n.length > 100))) return fail(400, "skip is a list of up to 50 routine or project names.");
  store.set({ minutes: b.minutes as number | undefined, commit: b.commit as boolean | undefined, choices: b.choices as boolean | undefined, skip: b.skip as string[] | undefined, wait: b.wait as number | undefined });
  return answer();
}
