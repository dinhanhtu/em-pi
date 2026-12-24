// Says in the journal when the server stops answering for a while, and which requests began around then. The text client
// and the phone only see "lost the connection"; a stall of this server's one thread looks like that, and nothing else
// records it. A blocked thread cannot name what blocks it, so the requests that started in or just before the stall are
// the lead: a synchronous handler among them is the suspect.

const TICK_MS = 250;
const STALL_MS = 1000;
const KEEP = 40;
const SHOWN = 6;

interface Started {
  at: number;
  label: string;
}

export class LagWatch {
  private last: number;
  private readonly recent: Started[] = [];

  constructor(
    now: number,
    private readonly log: (line: string) => void,
    private readonly stallMs = STALL_MS,
  ) {
    this.last = now;
  }

  note(label: string, now: number): void {
    this.recent.push({ at: now, label });
    if (this.recent.length > KEEP) this.recent.shift();
  }

  /** Called every TICK_MS; one that arrives later than that by `stallMs` means the thread was away. */
  tick(now: number): void {
    const lag = now - this.last - TICK_MS;
    const from = this.last + TICK_MS;
    this.last = now;
    if (lag < this.stallMs) return;
    // The last request begun before the stall, then every one begun during it, oldest first.
    const before = this.recent.filter((r) => r.at <= from).slice(-1);
    const during = this.recent.filter((r) => r.at > from);
    const lead = [...before, ...during].slice(0, SHOWN).map((r) => `${r.label} (${((r.at - from) / 1000).toFixed(1)}s)`);
    const more = before.length + during.length - lead.length;
    this.log(`loop stalled ${lag}ms, ending ${new Date(now).toISOString().slice(11, 19)}Z · requests begun in or just before it: ${lead.join(", ") || "none"}${more > 0 ? ` and ${more} more` : ""}`);
  }
}

let watch: LagWatch | null = null;

export function startLoopLag(log: (line: string) => void = console.warn): void {
  if (watch) return;
  watch = new LagWatch(Date.now(), log);
  setInterval(() => watch!.tick(Date.now()), TICK_MS);
}

/** Records that a request began; the lead a later stall report points at. */
export const noteRequest = (req: Request): void => {
  watch?.note(`${req.method} ${new URL(req.url).pathname}`, Date.now());
};
