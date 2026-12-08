// Every few seconds, while autopilot is on, answers the routine questions it may (see autopilot-rules.ts) and logs each one it
// answers or leaves. A question is looked at once: left ones stay in the Inbox and are not logged again and again.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { AutopilotLog, AutopilotStore } from "./autopilot.ts";
import type { PushPayload } from "./push.ts";
import { decide, isActive, type Question } from "./autopilot-rules.ts";
import { answerGate, answerGateText } from "./gate-answer.ts";
import { type GateFile, gatesDir, parseGateFile, tickRoutine } from "./gates.ts";

const CHECK_MS = 1_500;
/** More answers than this in an hour looks like an agent in a loop, not a person being helped: it switches itself off. */
export const HOURLY_CAP = 40;

export const questionOf = (g: GateFile): Question => ({ title: g.title, options: g.options, multi: g.multi, min: g.min, ...(g.input === "text" && { typed: { max: g.max ?? 2000 } }) });

export class AutopilotWatch {
  private readonly seen = new Set<string>();
  private busy = false;

  constructor(
    private readonly store: AutopilotStore,
    private readonly log: AutopilotLog,
    private readonly dir: () => string = gatesDir,
    private readonly now: () => number = Date.now,
    /** The other places a question can wait (an agent pane's ask form); each looks at its own and logs. */
    private readonly more: (watch: AutopilotWatch) => Promise<void> = async () => {},
    /** Told when it ends, so a switch that ran out (or was ended on another device) is not a silent change. */
    private readonly deliver: (p: PushPayload) => Promise<number> = async () => 0,
  ) {}

  private was: number | null = null;
  private answers: number[] = [];
  private capped = false;

  start(): void {
    setInterval(() => void this.check(), CHECK_MS).unref?.();
  }

  /** Runs the shared part of a decision: true when this question has not been looked at yet. */
  fresh(key: string): boolean {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    return true;
  }

  get settings() {
    return this.store.get();
  }

  note(e: Parameters<AutopilotLog["record"]>[0]): void {
    this.log.record(e, this.now());
    if (e.action === "answered") this.answers.push(this.now());
  }

  /** What it did since `since`, as the push that tells you it has stopped. */
  private ended(since: number): PushPayload {
    const mine = this.log.recent(500).filter((e) => e.at >= since);
    const answered = mine.filter((e) => e.action === "answered").length;
    const left = mine.filter((e) => e.action === "left").length;
    if (this.capped) {
      this.capped = false;
      return { title: "Autopilot stopped itself", body: `It answered ${HOURLY_CAP} questions in an hour, more than usual. Check that nothing is looping, then turn it on again.`, paneId: null, view: "inbox", tag: "autopilot-ended", kind: "gate" };
    }
    return {
      title: "Autopilot ended",
      body: answered + left === 0 ? "Nothing needed an answer." : `Answered ${answered}${left ? `, left ${left} for you in the Inbox` : ""}.`,
      paneId: null,
      view: "inbox",
      tag: "autopilot-ended",
      kind: "gate",
    };
  }

  async check(): Promise<void> {
    const s = this.store.get();
    let on = isActive(s, this.now());
    this.answers = this.answers.filter((t) => t > this.now() - 3_600_000);
    if (on && this.answers.length >= HOURLY_CAP) {
      this.store.set({ minutes: 0 }, this.now());
      this.capped = true;
      this.answers = [];
      on = false;
    }
    if (on) this.was = s.since ?? this.was ?? this.now();
    else if (this.was !== null) {
      const since = this.was;
      this.was = null;
      await this.deliver(this.ended(since)).catch(() => 0);
    }
    if (this.busy || !on) return;
    this.busy = true;
    try {
      this.gates();
      await this.more(this);
    } finally {
      this.busy = false;
    }
  }

  private gates(): void {
    const dir = this.dir();
    if (!existsSync(dir)) return;
    const s = this.store.get();
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      if (this.seen.has(`g:${id}`)) continue;
      let g: GateFile | null = null;
      try {
        g = parseGateFile(readFileSync(join(dir, name), "utf8"), id);
      } catch {
        continue;
      }
      if (!g || g.status !== "open" || (g.expires !== null && Date.parse(g.expires) <= this.now())) continue;
      this.seen.add(`g:${id}`);
      const entry = { source: "routine" as const, id, title: g.title };
      if (s.skip.includes(g.routine)) {
        this.note({ ...entry, action: "left", why: `you told autopilot to leave ${g.routine} to you` });
        continue;
      }
      const d = decide(questionOf(g), s);
      if (d.kind === "leave") {
        this.note({ ...entry, action: "left", why: d.why });
        continue;
      }
      const done = d.kind === "text" ? answerGateText(id, d.text, "autopilot", dir) : answerGate(id, d.ids, "autopilot", dir);
      if (!done.ok) {
        this.note({ ...entry, action: "left", why: `could not answer it: ${done.error}` });
        continue;
      }
      this.note({ ...entry, action: "answered", answer: d.kind === "text" ? d.text : d.labels.join(", "), why: d.why });
      tickRoutine(g.routine);
    }
  }
}
