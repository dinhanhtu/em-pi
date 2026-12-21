// What autopilot answers by itself, and what it leaves for a person. Pure, so every rule is tested. The line it holds: take
// the option the agent itself marked recommended, approve a commit-and-push, give a typed question "do the best"; leave
// anything else, and never approve a command the guard refused.

import { basename } from "node:path";

export interface AutopilotSettings {
  /** When autopilot ends (unix ms); null when it is off. */
  until: number | null;
  /** When it was last turned on, to count what it did before it ended. */
  since?: number;
  /** Approve a "commit and push?" question. */
  commit: boolean;
  /** Take the recommended option; type "do the best" where a question needs typing. */
  choices: boolean;
  /** Routines (and, with `project:` in front, projects) whose questions it never answers, however safe they look. */
  skip: string[];
  /** Minutes a question must wait unanswered by a person before autopilot may answer it; 0: at once. */
  wait: number;
}

export interface Question {
  title: string;
  options: { id: string; label: string }[];
  multi: boolean;
  min: number;
  /** A question answered by typing; `max` is its character limit. */
  typed?: { max: number };
}

export type Decision =
  | { kind: "choose"; ids: string[]; labels: string[]; why: string }
  | { kind: "text"; text: string; why: string }
  | { kind: "leave"; why: string };

/** A `skip` entry with this prefix names a project (the folder an agent pane runs in) instead of a routine. */
export const PROJECT_PREFIX = "project:";
export const skipsProject = (s: Pick<AutopilotSettings, "skip">, cwd: string): boolean => s.skip.includes(PROJECT_PREFIX + (basename(cwd) || cwd));

export const DO_THE_BEST = "Do the best you can: take the safest reasonable choice, say in one line what you assumed, and carry on.";

export const isActive = (s: AutopilotSettings, now: number): boolean => s.until !== null && s.until > now && (s.commit || s.choices);

const GUARD = /allow this command|run this command/i;
export const COMMIT_PUSH = /commit\s*(?:and|&|\/|,)?\s*push|push\s+and\s+commit/i;
const YES = /^(approve|yes|commit|go|ok|okay)\b/i;

/** The option an agent marked recommended; `(Recommended)` in its label is how omp's `ask` and the routine `ask` tool say it. */
export const recommended = (q: Pick<Question, "options">): { id: string; label: string }[] => q.options.filter((o) => /\brecommended\b/i.test(o.label));

const clean = (label: string): string => label.replace(/\s*\(recommended\)\s*/i, "").trim();

export function decide(q: Question, s: AutopilotSettings): Decision {
  if (GUARD.test(q.title)) return { kind: "leave", why: "a command the guard refused is never approved automatically" };
  if (q.typed) {
    if (!s.choices) return { kind: "leave", why: "it needs typing and the typed-answer switch is off" };
    if (q.typed.max < DO_THE_BEST.length || q.min > DO_THE_BEST.length) return { kind: "leave", why: "it needs a typed answer of a length autopilot cannot give" };
    return { kind: "text", text: DO_THE_BEST, why: "it needs typing: answered 'do the best'" };
  }
  if (q.options.length === 1 && q.options[0]!.id === "ok") return { kind: "leave", why: "it only needs reading and an Ok" };
  if (s.commit && !q.multi && COMMIT_PUSH.test(q.title)) {
    const yes = q.options.find((o) => o.id === "approve") ?? q.options.find((o) => YES.test(o.label));
    return yes ? { kind: "choose", ids: [yes.id], labels: [clean(yes.label)], why: "commit and push approved" } : { kind: "leave", why: "no option approves the commit" };
  }
  if (!s.choices) return { kind: "leave", why: "the recommended-option switch is off" };
  const rec = recommended(q);
  if (rec.length === 0) return { kind: "leave", why: "no option is marked recommended: it needs your call" };
  if (!q.multi && rec.length > 1) return { kind: "leave", why: "more than one option is marked recommended" };
  if (rec.length < q.min) return { kind: "leave", why: `it needs at least ${q.min} choices` };
  return { kind: "choose", ids: rec.map((o) => o.id), labels: rec.map((o) => clean(o.label)), why: "took the recommended option" };
}
