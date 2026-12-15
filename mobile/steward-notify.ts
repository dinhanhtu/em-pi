// Notifications in the steward's words. When an agent finishes or starts waiting, the push says what the agent just did or
// what it needs, written by the same cheap model, instead of the screen's last line. It is held back for the model call (a few
// seconds) and falls back to the plain push when the model is slow, busy or fails, so a notification is never lost. An approval
// goes out at once with its buttons: it is the one kind where seconds matter.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { PushPayload } from "./push.ts";
import { MODEL_RE } from "./routine-models.ts";
import { startSteward, stewardState, type Brief, type Facts, type Started } from "./steward.ts";
import { gatherFacts, type Gathered } from "./steward-facts.ts";

export interface NotifySettings {
  on: boolean;
  /** Empty: omp's default model. */
  model: string;
  focus: string;
}
const OFF: NotifySettings = { on: false, model: "", focus: "" };
const MAX_BODY = 240;
const GIVE_UP_MS = 9_000;
const ASK = "Write a phone notification of at most 30 words: what the agent just finished, or what it needs from me and what I should do. No greeting.";

export class NotifyStore {
  private cur: NotifySettings | null = null;
  constructor(private readonly file = join(CONFIG_DIR, "steward-notify.json")) {}

  get(): NotifySettings {
    if (this.cur) return this.cur;
    try {
      const j = JSON.parse(readFileSync(this.file, "utf8")) as Partial<NotifySettings>;
      this.cur = { on: j.on === true, model: typeof j.model === "string" && MODEL_RE.test(j.model) ? j.model : "", focus: typeof j.focus === "string" ? j.focus.slice(0, 300) : "" };
    } catch {
      this.cur = OFF;
    }
    return this.cur;
  }

  set(next: NotifySettings): void {
    this.cur = next;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(next), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}
let shared: NotifyStore | undefined;
export const notifyStore = (): NotifyStore => (shared ??= new NotifyStore());

export interface NarrateDeps {
  settings(): NotifySettings;
  facts(paneId: string): Promise<Gathered>;
  start(paneId: string, facts: Facts, b: Brief, model: string | null): Started;
  state: typeof stewardState;
  giveUpMs: number;
  pollMs: number;
}
const live: NarrateDeps = { settings: () => notifyStore().get(), facts: gatherFacts, start: startSteward, state: stewardState, giveUpMs: GIVE_UP_MS, pollMs: 250 };

/**
 * `deliver` that rewrites an agent's finish or question into the steward's words first. The push goes out in the background and
 * this resolves at once with 0: the watcher that calls it handles every pane in turn, and one model call must not hold up the rest.
 */
export function narrated(deliver: (p: PushPayload) => Promise<number>, d: NarrateDeps = live): (p: PushPayload) => Promise<number> {
  const narrate = async (payload: PushPayload, s: NotifySettings): Promise<void> => {
    const g = await d.facts(payload.paneId!).catch(() => null);
    const started = g?.ok ? d.start(payload.paneId!, g.facts, { ask: ASK, focus: s.focus }, s.model || null) : null;
    if (started?.ok) {
      for (const until = Date.now() + d.giveUpMs; Date.now() < until; ) {
        const j = d.state(started.id);
        if (j?.state === "done" && j.text) return void (await deliver({ ...payload, body: j.text.slice(0, MAX_BODY) }));
        if (!j || j.state === "failed") break;
        await new Promise((r) => setTimeout(r, d.pollMs));
      }
    }
    await deliver(payload);
  };
  return async (payload) => {
    const s = d.settings();
    if (!s.on || !payload.paneId || !payload.tag.startsWith("finish-") || payload.approvalId) return deliver(payload);
    void narrate(payload, s).catch((err) => console.warn(`steward notification: ${(err as Error).message}`));
    return 0;
  };
}
