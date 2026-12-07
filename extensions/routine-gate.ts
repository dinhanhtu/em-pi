// An agent that `em routine` starts (`omp -p`) has nobody at its terminal, so a clarifying question or a "run this command?" would
// be guessed or refused. When em tells the step which gate folder it works in (EM_GATES_DIR, EM_ROUTINE, EM_RUN_KEY, EM_STEP_ID),
// the question becomes a gate file instead: the phone shows it with its options in the Inbox, and the agent waits here until it is
// answered, so the step goes on with what the person chose.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type Env = Record<string, string | undefined>;

export interface StepGates {
  dir: string;
  routine: string;
  run: string;
  step: string;
}

export interface GateOption {
  id: string;
  label: string;
  detail?: string;
}

export interface GateSpec {
  title: string;
  body: string;
  options: GateOption[];
  multi?: boolean;
  /** A question answered by typing instead of choosing. */
  text?: { placeholder?: string; max: number };
}

export type Answer = { kind: "answered"; selected: string[]; text?: string } | { kind: "none"; why: "timeout" | "aborted" };

export interface WaitOptions {
  timeoutMs: number;
  pollMs?: number;
  signal?: AbortSignal;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** The step this process works for, or null outside a routine step (a person's own terminal, an em that does not name the step). */
export function stepGates(env: Env = process.env): StepGates | null {
  const { EM_GATES_DIR: dir, EM_ROUTINE: routine, EM_RUN_KEY: run, EM_STEP_ID: step } = env;
  return dir && routine && run && step ? { dir, routine, run, step } : null;
}

/** Minutes a question waits for a person (`EM_ASK_TIMEOUT_MIN`, default 45): the step's own timeout ends the agent whatever is asked. */
export function waitMinutes(env: Env = process.env): number {
  const n = Number(env.EM_ASK_TIMEOUT_MIN);
  return Number.isFinite(n) && n >= 1 && n <= 720 ? Math.floor(n) : 45;
}

let counter = 0;

/** A gate id is also its file name: letters, digits and `._@:-`, at most 120. */
function gateId(at: StepGates, now: number): string {
  const base = `${at.routine}-${at.run}-${at.step}`.replace(/[^A-Za-z0-9._@-]/g, ".").slice(0, 80);
  return `${base}-ask-${now.toString(36)}${(counter++).toString(36)}`;
}

/** Writes a gate in the shape `em routine gates` and the phone read; returns its id. */
export function openGate(at: StepGates, spec: GateSpec, now = Date.now(), minutes = waitMinutes()): string {
  const id = gateId(at, now);
  const gate = {
    v: 1,
    id,
    routine: at.routine,
    run: at.run,
    step: at.step,
    title: spec.title.slice(0, 200),
    body: spec.body.slice(0, 2000),
    options: spec.options.map((o) => ({ id: o.id, label: o.label.slice(0, 200), ...(o.detail ? { detail: o.detail.slice(0, 400) } : {}) })),
    multi: spec.multi === true,
    min: 1,
    ...(spec.text ? { input: "text", max: spec.text.max, ...(spec.text.placeholder ? { placeholder: spec.text.placeholder } : {}) } : {}),
    created: new Date(now).toISOString(),
    expires: new Date(now + minutes * 60_000).toISOString(),
    status: "open",
  };
  mkdirSync(at.dir, { recursive: true, mode: 0o700 });
  writeFileSync(join(at.dir, `${id}.json`), JSON.stringify(gate, null, 2), { mode: 0o600 });
  return id;
}

/** Changes a gate's status and keeps every other field (the phone adds the answer). A gate already answered is left alone. */
export function closeGate(at: StepGates, id: string, status: "expired" | "cancelled"): void {
  const file = join(at.dir, `${id}.json`);
  try {
    const g = JSON.parse(readFileSync(file, "utf8")) as { status?: string };
    if (g.status !== "open") return;
    writeFileSync(file, JSON.stringify({ ...g, status }, null, 2), { mode: 0o600 });
  } catch {
    // a gate that is gone has nothing to close
  }
}

const realSleep = (ms: number): Promise<void> => Bun.sleep(ms);

/** Waits until the gate is answered. When the wait ends first, the gate is closed so it does not stay on the phone. */
export async function waitForAnswer(at: StepGates, id: string, o: WaitOptions): Promise<Answer> {
  const sleep = o.sleep ?? realSleep, now = o.now ?? Date.now, poll = o.pollMs ?? 2000;
  const end = now() + o.timeoutMs;
  for (;;) {
    try {
      const g = JSON.parse(readFileSync(join(at.dir, `${id}.json`), "utf8")) as { status?: string; answer?: { selected?: unknown; text?: unknown } };
      if (g.status === "answered" && g.answer) {
        const selected = Array.isArray(g.answer.selected) ? g.answer.selected.filter((s): s is string => typeof s === "string") : [];
        return { kind: "answered", selected, ...(typeof g.answer.text === "string" ? { text: g.answer.text } : {}) };
      }
      // Cancelled or expired from outside (the run was stopped): there is nobody to wait for.
      if (g.status === "cancelled" || g.status === "expired") return { kind: "none", why: "timeout" };
    } catch {
      // the file is being rewritten; look again
    }
    if (o.signal?.aborted) {
      closeGate(at, id, "cancelled");
      return { kind: "none", why: "aborted" };
    }
    if (now() >= end) {
      closeGate(at, id, "expired");
      return { kind: "none", why: "timeout" };
    }
    await sleep(poll);
  }
}

/** Asks a person to allow a command the guard would otherwise refuse for want of someone to ask. `null` outside a routine step. */
export async function askToAllow(command: string, why: string, env: Env = process.env, wait: Partial<WaitOptions> = {}): Promise<"approved" | "denied" | "none" | null> {
  const at = stepGates(env);
  if (!at) return null;
  const id = openGate(at, { title: "Allow this command?", body: `\`\`\`\n${command.slice(0, 1500)}\n\`\`\`\n\n${why.slice(0, 400)}`, options: [{ id: "approve", label: "Approve" }, { id: "deny", label: "Deny" }] });
  const a = await waitForAnswer(at, id, { timeoutMs: waitMinutes(env) * 60_000, ...wait });
  if (a.kind === "none") return "none";
  return a.selected.includes("approve") ? "approved" : "denied";
}

/** What to show the person for a tool call the guard refused: a shell command as it is, any other tool by name and its arguments. */
export function describeCall(toolName: string, input: unknown): string {
  const command = (input as { command?: unknown } | null | undefined)?.command;
  if (typeof command === "string" && command) return command;
  return `${toolName} ${JSON.stringify(input ?? {})}`.slice(0, 600);
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is a library for em-routine-ask.ts and em-safety.ts.
export default function routineGate(): void {}
