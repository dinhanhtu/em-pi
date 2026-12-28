// GET /api/sonus/live?ids=57,60: which of those PipeWire nodes has sound on it right now, as Server-Sent
// Events, `data: {"live":[60]}` once at the start and again whenever the set changes. While the phone listens,
// one low-rate `pw-cat` records each running node: a sink's monitor, a source, or an app's playback stream.

/** -50 dBFS in s16 units: above a quiet converter, below anything you would call sound. */
export const LIVE_PEAK = 104;
/** How long a node stays lit after its last loud chunk, so speech and track gaps do not blink. */
const HOLD_MS = 1500;
const RESCAN_MS = 3000;
const TICK_MS = 250;
const BEAT_MS = 4000;
const MAX_IDS = 64;

export type Probe = { id: number; target: string; sink: boolean };
/** The fields of a `pw-dump` object read here. */
type PwObject = { id: number; info?: { state?: string; props?: Record<string, unknown> } };

/**
 * What to record for each wanted node, from `pw-dump`. Only running nodes: the others are silent. Devices are
 * targeted by name; app streams share names, so they go by object serial.
 */
export function probes(dump: PwObject[], ids: ReadonlySet<number>): Probe[] {
  const out: Probe[] = [];
  for (const o of dump) {
    if (!ids.has(o.id) || o.info?.state !== "running") continue;
    const props = o.info.props ?? {};
    const kind = props["media.class"];
    if (kind === "Audio/Sink" || kind === "Audio/Source")
      out.push({ id: o.id, target: String(props["node.name"]), sink: kind === "Audio/Sink" });
    else if (kind === "Stream/Output/Audio")
      out.push({ id: o.id, target: String(props["object.serial"]), sink: false });
  }
  return out;
}

/** Peak of an s16le stream fed in chunks; a sample split between two chunks is carried over. */
export function peakMeter(): (chunk: Uint8Array) => number {
  let low = -1;
  return (chunk) => {
    let peak = 0;
    for (const byte of chunk) {
      if (low < 0) {
        low = byte;
        continue;
      }
      const sample = ((byte << 8) | low) << 16 >> 16;
      peak = Math.max(peak, Math.abs(sample));
      low = -1;
    }
    return peak;
  };
}

async function dumpGraph(): Promise<PwObject[]> {
  const proc = Bun.spawn([process.env.EM_PW_DUMP || "pw-dump"], { stdout: "pipe", stderr: "ignore" });
  return (await new Response(proc.stdout).json()) as PwObject[]; // PipeWire's own tool, on this PC
}

type Recorder = { id: number; proc: ReturnType<typeof Bun.spawn>; heard: number };

export function liveStream(req: Request, url: URL): Response {
  const ids = new Set((url.searchParams.get("ids") ?? "").split(",").filter((s) => /^\d+$/.test(s)).map(Number));
  if (!ids.size || ids.size > MAX_IDS)
    return Response.json({ error: `ids must name 1 to ${MAX_IDS} nodes` }, { status: 400 });

  const recorders = new Map<string, Recorder>();
  let stopped = false;
  let tick: ReturnType<typeof setInterval> | undefined;
  let rescan: ReturnType<typeof setTimeout> | undefined;

  const record = (probe: Probe): Recorder => {
    const proc = Bun.spawn(
      [
        process.env.EM_PW_CAT || "pw-cat",
        "--record", "--raw", "--format", "s16", "--rate", "8000", "--channels", "1", "--latency", "200ms",
        "--target", probe.target,
        // Passive, so listening never keeps a node awake. The name starts with "wbmeter" so node lists hide it.
        "-P", "node.passive=true", "-P", "node.name=wbmeter-live",
        ...(probe.sink ? ["-P", "stream.capture.sink=true"] : []),
        "-",
      ],
      { stdin: "ignore", stdout: "pipe", stderr: "ignore" },
    );
    const recorder: Recorder = { id: probe.id, proc, heard: 0 };
    const peak = peakMeter();
    void (async () => {
      for await (const chunk of proc.stdout)
        if (peak(chunk) >= LIVE_PEAK) recorder.heard = Date.now();
    })().catch(() => {});
    return recorder;
  };

  /** Starts and ends recorders so there is one per running wanted node. A dead one is replaced. */
  const scan = async () => {
    const wanted = new Map(probes(await dumpGraph(), ids).map((p) => [`${p.id} ${p.target}`, p]));
    if (stopped) return;
    for (const [key, r] of recorders)
      if (!wanted.has(key) || r.proc.exitCode !== null) {
        r.proc.kill();
        recorders.delete(key);
      }
    for (const [key, probe] of wanted) if (!recorders.has(key)) recorders.set(key, record(probe));
  };

  const stop = () => {
    stopped = true;
    clearInterval(tick);
    clearTimeout(rescan);
    for (const r of recorders.values()) r.proc.kill();
    recorders.clear();
  };

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const out = new TextEncoder();
      let sent = "";
      let wroteAt = 0;
      const write = (text: string) => {
        controller.enqueue(out.encode(text));
        wroteAt = Date.now();
      };
      const fail = (error: unknown) => {
        if (stopped) return;
        stop();
        controller.error(error);
      };
      const loop = () =>
        scan().then(() => {
          if (!stopped) rescan = setTimeout(loop, RESCAN_MS);
        }, fail);
      void loop();
      tick = setInterval(() => {
        const now = Date.now();
        const live = [...recorders.values()].filter((r) => now - r.heard < HOLD_MS).map((r) => r.id).sort((a, b) => a - b);
        const data = JSON.stringify({ live });
        if (data !== sent) write(`data: ${(sent = data)}\n\n`);
        else if (now - wroteAt >= BEAT_MS) write(": ping\n\n");
      }, TICK_MS);
      req.signal.addEventListener("abort", () => {
        if (stopped) return;
        stop();
        controller.close();
      });
    },
    cancel: stop,
  });
  return new Response(body, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache" } });
}
