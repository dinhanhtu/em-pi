// POST /api/sonus/run — the phone's way into the PC's audio chain (EQ, DSP, volumes, mic and speaker routes).
// The work is done by the host's own `sonus --json …` CLI, which already range-checks every value and
// resolves nodes by name. The phone names the command; this route runs it with argv only (no shell),
// after checking it against a short list of commands and one strict token shape. Behind the dashboard login.
//
// GET /api/sonus/meter — the PC's VU meter as a Server-Sent Events stream: one `wbmeter --levels` per open
// stream, the same needles the PC's bar draws, killed when the phone stops listening.
//
// GET /api/sonus/live — which nodes have sound on them; see sonus-live.ts.

import { homedir } from "node:os";
import { join } from "node:path";
import { requireWrite } from "./auth.ts";
import { liveStream } from "./sonus-live.ts";

const TIMEOUT_MS = 8000;
/** Under Bun's 10 s idle timeout: a silent PC prints no levels. */
const METER_BEAT_MS = 4000;
const METER_INTERVAL_MS = "50";
const MAX_ARGS = 12;
const MAX_OUT = 256 * 1024;
/** Node names carry dots, dashes, brackets and underscores; flags never pass (`-5%` and `+5%` are volume steps). */
const TOKEN = /^(?:[+-]\d[\d.]*%?|[A-Za-z0-9_.:=%@[\]][A-Za-z0-9_.:=%@+\-[\]]*)$/;
const ONOFF = new Set(["on", "off"]);

/** The commands a phone may run. `mute` with no state toggles, so it must name one; `fx` is read or preset-load only. */
const COMMANDS: Record<string, (rest: string[]) => string | null> = {
  nodes: (r) => (r.length <= 1 ? null : "nodes takes at most one filter"),
  links: (r) => (r.length <= 1 ? null : "links takes at most one filter"),
  locks: (r) => (r.length === 0 ? null : "locks takes no arguments"),
  sources: (r) => (r.length === 0 ? null : "sources takes no arguments"),
  targets: (r) => (r.length === 1 ? null : "targets needs one source"),
  status: (r) => (r.length === 0 ? null : "status takes no arguments"),
  eq: (r) => (r[0] === "set" || r[0] === "flat" || r.length === 0 ? null : "eq is list, set or flat"),
  dsp: () => null,
  vol: (r) => (r.length === 1 || r.length === 2 ? null : "vol needs a node and an optional level"),
  mute: (r) => (r.length === 2 && ONOFF.has(r[1]!) ? null : "mute needs a node and on or off"),
  link: (r) => (r.length === 2 ? null : "link needs a source and a sink"),
  unlink: (r) => (r.length === 2 ? null : "unlink needs a source and a sink"),
  lock: (r) => (r.length === 2 ? null : "lock needs a source and a sink"),
  profile: (r) => (r.length <= 1 ? null : "profile takes at most a name"),
  fx: (r) => (r[0] === "get" || (r[0] === "load" && r.length === 2) ? null : "fx is get or load"),
};

/** Why these args may not run, or null. */
export function refusal(args: unknown): string | null {
  if (!Array.isArray(args) || args.length === 0 || args.length > MAX_ARGS) return "args must be a short, non-empty list";
  if (!args.every((a) => typeof a === "string" && a.length <= 120 && TOKEN.test(a))) return "an argument has a character that is not allowed";
  const [cmd, ...rest] = args as string[];
  const check = COMMANDS[cmd!];
  return check ? check(rest) : `unknown command: ${cmd}`;
}

async function run(args: string[]): Promise<Response> {
  let proc: ReturnType<typeof Bun.spawn>;
  try {
    const bin = process.env.EM_SONUS_BIN?.trim() || join(homedir(), ".local", "bin", "sonus");
    proc = Bun.spawn([bin, "--json", ...args], { stdout: "pipe", stderr: "pipe", stdin: "ignore" });
  } catch {
    return Response.json({ ok: false, error: "sonus is not installed on the PC." }, { status: 502 });
  }
  const timer = setTimeout(() => proc.kill(), TIMEOUT_MS);
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout as ReadableStream).text(),
    new Response(proc.stderr as ReadableStream).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  if (code !== 0) {
    const words = (err || out).trim().slice(0, 400) || "sonus failed";
    return Response.json({ ok: false, error: words }, { status: /backend (stopped|not running)|connection refused/i.test(words) ? 502 : 422 });
  }
  if (out.length > MAX_OUT) return Response.json({ ok: false, error: "answer too large" }, { status: 502 });
  try {
    return Response.json({ ok: true, result: JSON.parse(out) });
  } catch {
    return Response.json({ ok: true, result: out.trim() });
  }
}

function meter(req: Request): Response {
  let proc: Bun.Subprocess<"ignore", "pipe", "ignore">;
  try {
    const bin = process.env.EM_WBMETER_BIN?.trim() || join(homedir(), ".local", "bin", "wbmeter");
    proc = Bun.spawn([bin, "--levels", "--interval", METER_INTERVAL_MS], { stdin: "ignore", stdout: "pipe", stderr: "ignore" });
  } catch {
    return Response.json({ ok: false, error: "wbmeter is not installed on the PC." }, { status: 502 });
  }
  const enc = new TextEncoder();
  let beat: Timer | undefined;
  const stop = () => {
    clearInterval(beat);
    proc.kill();
  };
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (s: string) => {
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          stop();
        }
      };
      req.signal.addEventListener("abort", stop);
      beat = setInterval(() => write(": ping\n\n"), METER_BEAT_MS);
      write(": connected\n\n");
      let tail = "";
      const text = new TextDecoder();
      for await (const chunk of proc.stdout) {
        const lines = (tail + text.decode(chunk, { stream: true })).split("\n");
        tail = lines.pop()!;
        for (const line of lines) write(`data: ${line}\n\n`);
      }
      stop();
      try {
        controller.close();
      } catch {
        // already cancelled by the client
      }
    },
    cancel: stop,
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache", "x-accel-buffering": "no" } });
}

export async function handleSonus(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const metering = url.pathname === "/api/sonus/meter" && req.method === "GET";
  const listening = url.pathname === "/api/sonus/live" && req.method === "GET";
  if (!metering && !listening && url.pathname !== "/api/sonus/run") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (metering) return meter(req);
  if (listening) return liveStream(req, url);
  if (req.method !== "POST") return Response.json({ ok: false, error: "POST only" }, { status: 405 });
  let body: { args?: unknown };
  try {
    body = (await req.json()) as { args?: unknown };
  } catch {
    return Response.json({ ok: false, error: "body must be JSON" }, { status: 400 });
  }
  const why = refusal(body?.args);
  if (why) return Response.json({ ok: false, error: why }, { status: 400 });
  return run(body.args as string[]);
}
