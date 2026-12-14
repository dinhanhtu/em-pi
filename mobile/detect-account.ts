// Which account an omp pane uses, asked of omp itself. An omp started before the tmux-account extension was installed
// publishes nothing, but `/session pin active` makes it say "Pinned <account> to this session for <provider>." That
// pins the account it was already using, so the session keeps using it; it is only sent to an idle pane, and only when
// the person taps the button, because it types into the agent.

import { captureTarget, sendCommand } from "./detect.ts";
import { detectedAccounts } from "./detected-store.ts";
import { notIdle } from "./idle-gate.ts";
import { sessionForPane } from "./pane-session.ts";
import { resolve, type Failure } from "./screen.ts";

export interface Detected {
  provider: string; // "anthropic", or the provider's name as omp spells it
  account: string | null; // omp's label for the account: its email, with the organisation after it; null when it has none signed in
  at: number;
}

type Reply = { provider: string; account: string | null };

/** What the answer is kept under: the omp session's log (the account is pinned to the session), else the pane until it has one. */
export const detectKey = (paneId: string, file?: string | null): string => file ?? `pane:${paneId}`;

export const detectedFor = (key: string, now = Date.now()): Detected | null => detectedAccounts().get(key, now);

const providerId = (name: string): string => (/anthropic/i.test(name) ? "anthropic" : name.toLowerCase());

const squash = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Whether a saved answer still describes the session: it was the account of one provider, so a model change to another
 * provider (the log says which) makes it the wrong account. omp spells a provider "OpenAI Codex" where its log says
 * `openai-codex`, so the two are compared by their letters and digits, one allowed to be the start of the other.
 */
export function stillAnswers(d: Detected, modelProvider: string | null): boolean {
  if (!modelProvider) return true;
  const a = squash(d.provider);
  const b = squash(modelProvider);
  return a.startsWith(b) || b.startsWith(a);
}

/**
 * omp's answers to `/session pin active` on the screen, oldest first. omp wraps its own text to the pane's width (a phone
 * pane is often 40 columns), at spaces and with a leading space, so the screen is read as one line of words.
 */
export function pinReplies(screen: string): Reply[] {
  const flat = screen.split("\n").map((l) => l.trim()).join(" ");
  const out: { at: number; reply: Reply }[] = [];
  const add = (re: RegExp, make: (m: RegExpExecArray) => Reply) => {
    for (const m of flat.matchAll(re)) out.push({ at: m.index, reply: make(m as RegExpExecArray) });
  };
  // A label has no "Pinned " in it, so ordinary text that starts with the word cannot swallow a later real answer.
  add(/Pinned ((?:(?!Pinned ).){1,120}?) to this session for (.{1,60}?)\.(?=\s|$)/g, (m) => ({ provider: providerId(m[2]!), account: m[1]! }));
  add(/No stored OAuth accounts for (.{1,60}?)\./g, (m) => ({ provider: providerId(m[1]!), account: null }));
  add(/No (.{1,60}?) account matches "active"/g, (m) => ({ provider: providerId(m[1]!), account: null }));
  return out.sort((a, b) => a.at - b.at).map((o) => o.reply);
}

/**
 * omp's refusal of the command while it streams: "Cannot pin an account while the session is streaming." The idle gate can
 * read a quiet long tool call as idle, so the command can reach a streaming omp, which refuses it instead of answering:
 * that is a busy pane (409, which the phone's button already waits out and re-asks), not a deaf one (504). Counted on the
 * flattened screen, like the answers, because omp wraps the sentence on a narrow pane; and only a refusal that was not
 * there before counts, because an old one stays in the scrollback.
 */
export const pinRefusals = (screen: string): number => {
  const flat = screen.split("\n").map((l) => l.trim()).join(" ");
  return flat.match(/Cannot pin an account while the session is streaming/g)?.length ?? 0;
};

const same = (a: Reply | undefined, b: Reply | undefined) => a?.provider === b?.provider && a?.account === b?.account;
const sleep = (ms: number): Promise<void> => {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, ms);
  return promise;
};

export interface Io {
  capture: () => Promise<string>;
  send: () => Promise<boolean>;
  wait: (ms: number) => Promise<void>;
  now: () => number;
}

/** Sends the command and waits (up to ~4 s) for omp's answer to show on the screen. */
export async function askPin(io: Io): Promise<({ ok: true } & Detected) | Failure> {
  const screen0 = await io.capture();
  const before = pinReplies(screen0);
  const refused = pinRefusals(screen0);
  if (!(await io.send())) return { ok: false, error: "Delivery to nvim terminal failed.", status: 502 };
  for (let i = 0; i < 14; i++) {
    await io.wait(300);
    const screen = await io.capture();
    if (pinRefusals(screen) > refused) return { ok: false, error: "omp is streaming an answer: it will say its account when it finishes.", status: 409 };
    const after = pinReplies(screen);
    // A reply is new when there are more of them than before, or the last one is not the one that was last.
    if (after.length > before.length || (after.length > 0 && !same(after.at(-1), before.at(-1)))) return { ok: true, ...after.at(-1)!, at: io.now() };
  }
  // omp replaces its previous status line, so asking twice gives an identical screen: the answer that is there is this one.
  // The pane was idle when asked, so a stale one cannot be mistaken for a reply to something else.
  const last = before.at(-1);
  return last ? { ok: true, ...last, at: io.now() } : { ok: false, error: "omp did not answer. Is it at its prompt?", status: 504 };
}

export async function detectAccount(paneId: string): Promise<({ ok: true } & Detected) | Failure> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  const target = r.target;
  if (r.agent !== "omp" || !target) return { ok: false, error: "Only an omp pane can say which account it uses.", status: 403 };
  // Awaited, not the list's background lookup: without the log, a working omp whose screen has not changed yet reads as idle.
  const busy = await notIdle(r);
  if (busy) return busy;
  const done = await askPin({ capture: () => captureTarget(target, 200), send: () => sendCommand(target, "/session pin active"), wait: sleep, now: Date.now });
  if (done.ok) detectedAccounts().set(detectKey(paneId, (await sessionForPane(r.pane, target))?.file), { provider: done.provider, account: done.account, at: done.at });
  return done;
}
