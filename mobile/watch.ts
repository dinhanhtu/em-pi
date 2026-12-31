// Idle watcher: polls agent panes and reports runs that went quiet.

import { basename } from "node:path";
import { agentOf } from "./agents.ts";
import { captureTarget, resolveOmpTargets } from "./detect.ts";
import type { IdleTracker, Notifier, WaitTracker } from "./notify.ts";
import { APPROVAL_AGENTS } from "./approval.ts";
import { approvalOf, DEEP_LINES } from "./approval-deep.ts";
import { parseAgyAsk } from "./agy-ask.ts";
import { parseClaudeAsk } from "./claude-ask.ts";
import { openAsk } from "./pending-ask.ts";
import { lastPromptCached, sessionFileCached } from "./prompts.ts";
import { inferStatus, wantsYesNo } from "./status.ts";
import { capturePane, listPanes } from "./panes.ts";

/** A dialog that parsed as an approval is not output scrolling past, so it is announced once two polls in a row show it. */
export const APPROVAL_SETTLE_MS = 1_200;

const hash = (s: string): string => String(Bun.hash(s));

export async function pollOnce(tracker: IdleTracker, waits: WaitTracker, notifier: Notifier, now = Date.now()): Promise<void> {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const live = new Set<string>();
  for (const pane of panes) {
    const target = targets.get(pane.paneId);
    const agent = target ? "omp" : agentOf(pane.command);
    if (!agent) continue;
    live.add(pane.paneId);
    const text = target ? await captureTarget(target, 30) : await capturePane(pane.paneId, agent === "agy" ? 50 : 30);
    const h = hash(text);
    const last = text.split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
    if (target) lastPromptCached(pane, target, now); // finds the session file the ask check reads
    const file = target ? sessionFileCached(pane.paneId) : null;
    const ompAsk = file !== null ? openAsk(file) : null;
    const approval = APPROVAL_AGENTS.has(agent) ? await approvalOf(text, () => (target ? captureTarget(target, DEEP_LINES) : capturePane(pane.paneId, DEEP_LINES))) : null;
    const claudeAsk = !approval && agent === "claude" ? parseClaudeAsk(text) : null;
    const agyAsk = !approval && agent === "agy" ? parseAgyAsk(text) : null;
    const screenAsk = claudeAsk ?? agyAsk;
    const ask = ompAsk ?? (screenAsk ? { id: screenAsk.id, form: screenAsk.form } : null);
    const asking = inferStatus(text, false, ask !== null || approval !== null) === "attention";
    // The tool box above an approval dialog keeps counting elapsed seconds, so the dialog itself says whether the screen has settled.
    const settleKey = approval ? hash(approval.id) : screenAsk ? hash(screenAsk.id) : h;
    const settleMs = approval || screenAsk ? APPROVAL_SETTLE_MS : undefined;
    if (waits.observe(pane.paneId, settleKey, asking, now, settleMs)) {
      const first = ask?.form.fields[0];
      const deck = ask?.form.deck;
      const question = first?.question
        ? [first.question, ...first.options.map((o, i) => `${i + 1}. ${o.label}`)].join(" ")
        : deck
          ? [deck.intro, deck.cards[0]?.body].filter(Boolean).join(" — ") || last
          : last;
      await notifier.needsYou({ paneId: pane.paneId, agent, project: basename(pane.cwd), question, yesNo: ask === null && approval === null && wantsYesNo(text), ...(approval && { approval }), ...(ask && { form: true }) });
    }
    if (!tracker.observe(pane.paneId, h, now)) continue;
    await notifier.finish({ paneId: pane.paneId, agent, project: basename(pane.cwd), summary: last, source: "idle" });
  }
  tracker.forgetExcept(live);
  waits.forgetExcept(live);
}

/** How long after the last signal the watcher looks once more: a run counts as over only after it has been quiet for the tracker's quiet period. */
const SETTLE_MS = 22_000;
/** Signals that arrive together share one look. */
const DEBOUNCE_MS = 400;

/**
 * Looks at the agent panes when a signal says something happened (`kick`), once more after things settle, and otherwise only
 * as a safety net: `idleEveryMs()` says how often (slow while the rex event stream is up, since rex reports each change).
 */
export function startWatcher(tracker: IdleTracker, waits: WaitTracker, notifier: Notifier, hasSubscribers: () => boolean, idleEveryMs: () => number = () => 3000): { kick: () => void } {
  let running = false;
  let again = false;
  const look = async (): Promise<void> => {
    if (!hasSubscribers()) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      await pollOnce(tracker, waits, notifier);
    } catch (err) {
      console.warn(`idle watcher: ${(err as Error).message}`);
    } finally {
      running = false;
      if (again) {
        again = false;
        void look();
      }
    }
  };
  let debounce: ReturnType<typeof setTimeout> | null = null;
  let settle: ReturnType<typeof setTimeout> | null = null;
  const kick = (): void => {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => void look(), DEBOUNCE_MS);
    debounce.unref?.();
    if (settle) clearTimeout(settle);
    settle = setTimeout(() => void look(), SETTLE_MS);
    settle.unref?.();
  };
  const net = (): void => {
    const t = setTimeout(() => {
      void look().finally(net);
    }, idleEveryMs());
    t.unref?.();
  };
  net();
  return { kick };
}
