// POST /api/webhook/<token> — em spec 088 phase B. The per-routine token (written by `em routine webhook generate`)
// authenticates the request itself: this family never needs the dashboard token. Contract paths live in
// em/specs/088-routine-webhook-trigger ("Phase A ↔ Phase B On-Disk Contract"); em-pi never reads routine YAML,
// the webhook events/pause config comes from `em routine list --json` like the rest of the routine data.
// The token is only ever string-compared — no path is built from it — so traversal in the URL cannot reach the filesystem.

import { execFile, spawn } from "node:child_process";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { appendFileSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import { detachedCommand } from "./detach.ts";

const MAX_BODY = 64 * 1024, RATE_LIMIT = 60, RATE_WINDOW_MS = 60_000, DEDUPE_MS = 24 * 3_600_000;
const NAME_RE = /^[A-Za-z0-9._-]{1,80}$/;
const WEBHOOK_RE = /^\/api\/webhook\/([^/]+)$/;

type LogStatus = "triggered" | "duplicate" | "skipped" | "paused";

// rate limit per token, 60/min fixed windows; small enough to never evict
const rate = new Map<string, { count: number; windowStart: number }>();

function tokenMatches(stored: string, given: string): boolean {
  if (stored.length !== given.length) return false;
  try {
    return timingSafeEqual(Buffer.from(stored), Buffer.from(given));
  } catch {
    return false;
  }
}

/** Which routine's token file holds this token; rescanned every request so a regenerated token dies immediately. */
function findRoutineByToken(dir: string, token: string): string | null {
  let files: string[];
  try {
    files = readdirSync(dir);
  } catch {
    return null;
  }
  for (const f of files) {
    if (!f.endsWith(".json")) continue;
    const name = f.slice(0, -5);
    if (!NAME_RE.test(name)) continue;
    let stored = "";
    try {
      const o: unknown = JSON.parse(readFileSync(join(dir, f), "utf8"));
      if (typeof o === "object" && o !== null && "token" in o && typeof o.token === "string") stored = o.token;
    } catch {
      continue;
    }
    if (stored && tokenMatches(stored, token)) return name;
  }
  return null;
}

/** The routine's webhook events and pause state from `em routine list --json`. No config (routine not listed, em
 * unreachable) reads as events [] / not paused: a token still serves its routine (spec 088 edge case 3). */
async function routineConfig(name: string): Promise<{ events: string[]; paused: { until: string | null } | null }> {
  const bin = process.env.EM_ROUTINE_BIN || "em";
  const { promise, resolve } = Promise.withResolvers<string>();
  execFile(bin, ["routine", "list", "--json"], { timeout: 5_000, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? "" : String(out)));
  const raw = await promise;
  try {
    const o: unknown = JSON.parse(raw);
    const list = typeof o === "object" && o !== null && "routines" in o && Array.isArray(o.routines) ? o.routines : [];
    const hit = list.find((r): r is Record<string, unknown> => typeof r === "object" && r !== null && "name" in r && r.name === name);
    let events: string[] = [];
    if (hit && "webhook" in hit && typeof hit.webhook === "object" && hit.webhook !== null) {
      const w = hit.webhook;
      if ("events" in w && Array.isArray(w.events)) events = w.events.filter((e): e is string => typeof e === "string").slice(0, 50);
    }
    let paused: { until: string | null } | null = null;
    if (hit && "paused" in hit && typeof hit.paused === "object" && hit.paused !== null) {
      const p = hit.paused;
      paused = { until: "until" in p && typeof p.until === "string" ? p.until : null };
    }
    return { events, paused };
  } catch {
    return { events: [], paused: null };
  }
}

/** One JSONL line per delivery. A log failure never turns an already-answered request into an error. */
function appendLog(state: string, routine: string, at: number, key: string, event: string, status: LogStatus): void {
  try {
    mkdirSync(join(state, "webhook"), { recursive: true });
    appendFileSync(join(state, "webhook", `${routine}-log.jsonl`), JSON.stringify({ at, idempotency_key: key, event, status }) + "\n");
  } catch {
    /* the delivery happened; the audit trail could not be written */
  }
}

/** Has this Idempotency-Key already triggered (or already been called a duplicate) for this routine in the last 24h?
 * The log is the index: appended in time order, so the scan stops at the first line older than the window. */
function seenKey(state: string, routine: string, key: string, now: number): boolean {
  let raw: string;
  try {
    raw = readFileSync(join(state, "webhook", `${routine}-log.jsonl`), "utf8");
  } catch {
    return false;
  }
  const lines = raw.split("\n").filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    let o: unknown;
    try {
      o = JSON.parse(lines[i]!);
    } catch {
      continue;
    }
    if (typeof o !== "object" || o === null) continue;
    if ("at" in o && typeof o.at === "number" && now - o.at > DEDUPE_MS) break; // the log is appended in time order
    if ("idempotency_key" in o && o.idempotency_key === key && "status" in o && (o.status === "triggered" || o.status === "duplicate")) return true;
  }
  return false;
}

function rateLimited(token: string, now: number): boolean {
  const hit = rate.get(token);
  if (!hit || now - hit.windowStart >= RATE_WINDOW_MS) {
    rate.set(token, { count: 1, windowStart: now });
    return false;
  }
  hit.count += 1;
  return hit.count > RATE_LIMIT;
}

export async function handleWebhook(req: Request, url: URL): Promise<Response | null> {
  const m = url.pathname.match(WEBHOOK_RE);
  if (!m) return null;
  if (req.method !== "POST") return Response.json({ ok: false, error: "method not allowed" }, { status: 405 });
  const token = m[1]!;
  const state = routinesStateDir();
  const routine = findRoutineByToken(join(state, "webhook"), token);
  if (!routine) return Response.json({ ok: false, error: "not found" }, { status: 404 }); // never 401, never says whether a routine exists
  if (rateLimited(token, Date.now())) return Response.json({ ok: false, error: "rate limit exceeded" }, { status: 429 });

  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BODY) return Response.json({ ok: false, error: "payload too large" }, { status: 413 });
  const body = Buffer.from(await req.arrayBuffer());
  if (body.byteLength > MAX_BODY) return Response.json({ ok: false, error: "payload too large" }, { status: 413 });
  let payload: unknown;
  try {
    payload = JSON.parse(body.toString("utf8"));
  } catch {
    return Response.json({ ok: false, error: "body is not valid JSON" }, { status: 400 });
  }

  const event = (req.headers.get("x-event-name") ?? "").slice(0, 120);
  const key = (req.headers.get("idempotency-key") ?? "").slice(0, 200);
  const cfg = await routineConfig(routine);
  const at = Date.now();
  if (cfg.events.length > 0 && !cfg.events.includes(event)) {
    appendLog(state, routine, at, key, event, "skipped");
    return Response.json({ ok: true, skipped: true });
  }
  if (cfg.paused && (cfg.paused.until === null || Date.parse(cfg.paused.until) > at)) {
    appendLog(state, routine, at, key, event, "paused");
    return Response.json({ ok: false, paused: true });
  }
  // The check-and-log tail below is synchronous after this last await, so two concurrent same-key POSTs cannot
  // interleave: whichever resumes first appends `triggered` before the other reads the log (no in-flight set needed).
  if (key && seenKey(state, routine, key, at)) {
    appendLog(state, routine, at, key, event, "duplicate");
    return Response.json({ ok: true, duplicate: true });
  }

  const triggerPath = join("/tmp", `em-webhook-${randomUUID()}.json`);
  try {
    writeFileSync(triggerPath, JSON.stringify({ payload, event, idempotency_key: key }), { mode: 0o600 });
  } catch {
    return Response.json({ ok: false, error: "could not stage the trigger file" }, { status: 500 });
  }
  try {
    const bin = process.env.EM_ROUTINE_BIN || "em";
    const [cmd, args] = detachedCommand(bin, ["routine", "run", routine, "--trigger-file", triggerPath]);
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    const sweep = () => {
      try {
        unlinkSync(triggerPath);
      } catch {
        /* already gone */
      }
    };
    child.on("error", sweep);
    child.on("close", sweep);
    child.unref();
  } catch (err) {
    try {
      unlinkSync(triggerPath);
    } catch {
      /* already gone */
    }
    return Response.json({ ok: false, error: `spawn failed: ${(err as Error).message}` }, { status: 500 });
  }
  appendLog(state, routine, Date.now(), key, event, "triggered");
  return Response.json({ ok: true });
}
