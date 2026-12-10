// Writing a routine from plain words: a headless omp (no tools, no memory, an empty folder) is given em's two example files and a
// short guide, and answers with a YAML file. `em routine validate` reads the answer; one refusal is fed back for a second try.
// Nothing here saves anything: the text goes back to the phone, where a person reads it and decides. It takes a minute, so it is
// a job the phone polls (a plain request would be cut by the server's idle timeout).

import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MODEL_RE } from "./routine-models.ts";
import { isFolder } from "./routine-projects.ts";
import { type Done, EXAMPLES, MAX_ROUTINE_BYTES, em, fail, validated } from "./routine-files.ts";

const MAX_WORDS = 2000;
const NAME = /^[A-Za-z0-9_-]{1,64}$/;
const KEEP_MS = 15 * 60_000;

export type Draft = { id: string; state: "working" | "done" | "failed"; yaml?: string; summary?: string; problem?: string; error?: string; at: number };
const jobs = new Map<string, Draft>();

const GUIDE = `You write routine files for \`em routine\`, a small runner that does a person's recurring chores from one YAML file. Turn the request into one complete routine file.

How a routine file works:
- name (letters, digits, - and _), description (one line), optional cwd (an absolute folder where commands run).
- schedule (optional): days [mon, tue, ...], windows ["09:00-12:00", "13:00-18:00"] (gaps are breaks), repeat (like 2h). Without a schedule the routine runs only when started by hand. Do not invent a schedule the request does not ask for.
- loop (optional), to take a list one item per run: from: [a command, printing a JSON list], or tasks: [...]; max (passes); until ("19:00"). Steps then read {{ task }}, {{ loop.index }}, {{ loop.total }}.
- steps run in order. Each has a unique id and exactly one of:
  run: [program, arg, ...] (no shell)   or   sh: "a shell line"
  http: {url, query, headers, body}, with items_at to pick a list out of the JSON answer
  gate: {ask: approve | ack | text, title, body, timeout: 3h, on_timeout: skip | fail} asks the person on their phone; or gate with items to pick from a list
  each: {items, max, steps: [...]} runs sub-steps once per item
  foreach: {items, limit, worktree, steps} runs the sub-step list once per item in parallel (up to limit at a time), each in its own git worktree when worktree: true. Use for per-feature pipelines: items is the list of feature slugs, sub-steps use the {{ item }} template variable for the slug, gates inside sub-steps reach the phone with the item name in the title.
  Available AI skills for run steps (use with omp -p): /sdd-specify <slug>, /sdd-plan <slug>, /sdd-tasks <slug>, /sdd-implement <slug>, /sdd-review <slug>, /sdd-test <slug>, /sdd-audit <slug>.
  Any step may also have when, timeout (like 30m), retries, on_error: stop | continue.
- To have an AI agent do work in a step, use run: [omp, -p, "the instruction"] with a timeout of 30m or more.
- Values: {{ steps.ID.items }}, {{ item.field }}, {{ env.NAME }}, {{ secret.NAME }}, {{ run.date }}.

Rules:
- Use only what the request needs, and comment the lines a person may want to change, in plain words.
- Put a gate (ask: approve) before anything hard to undo: deploy, delete, send, publish.
- Write cwd only for a folder the request names, as an absolute path or starting with ~/. Never write a placeholder: em refuses a folder that does not exist. Without cwd the commands start in the routine's project folder (given below when there is one), else in the person's home folder.
- Start with one comment line saying what the routine does.
- Answer with the complete file only, in one \`\`\`yaml block, and no other text.`;

/** An example without its "copy this to ..." header lines (the first comment line says what it does and stays), so a new file does not repeat them. */
function bare(example: string): string {
  const lines = example.split("\n");
  const at = lines.findIndex((l) => l.startsWith("name:"));
  return (at > 1 ? [lines[0]!, ...lines.slice(at)] : lines).join("\n");
}

function prompt(instruction: string, current: string | null, examples: string[], project: string | null): string {
  const ex = examples.map((e, i) => `Example ${i + 1}, as em prints it:\n\`\`\`yaml\n${bare(e).trim()}\n\`\`\``).join("\n\n");
  const edit = current === null ? "" : `\n\nThe routine as it is now:\n\`\`\`yaml\n${current.trim()}\n\`\`\`\nChange it as asked, keep everything else, and give back the whole file.`;
  const where = project === null ? "" : `\n\nThis routine lives in the project folder ${project}: its commands start there unless a step names another cwd.`;
  return `${GUIDE}\n\n${ex}${edit}${where}\n\nThe request:\n${instruction.trim()}`;
}

function omp(text: string, model: string | null): Promise<{ ok: true; out: string } | { ok: false; error: string }> {
  const cwd = mkdtempSync(join(tmpdir(), "routine-draft-"));
  const args = ["-p", "--no-tools", "--no-session", "--no-extensions", "--no-skills", "--no-rules", "--no-context-files", "--no-lsp", "--no-title", ...(model ? ["--model", model] : []), text];
  return new Promise((done) => {
    const child = execFile(process.env.EM_ROUTINE_OMP_BIN || "omp", args, { cwd, timeout: 150_000, maxBuffer: 1024 * 1024 }, (e, out, err) => {
      rmSync(cwd, { recursive: true, force: true });
      done(e ? { ok: false, error: `omp did not answer: ${String(err || e.message).trim().slice(0, 200)}` } : { ok: true, out: String(out) });
    });
    child.stdin?.end(); // omp -p waits for the end of a piped stdin before it starts

  });
}

/** The YAML in an answer: its first fenced block, else the whole answer when it already starts like a routine. */
export function yamlOf(answer: string): string | null {
  const fenced = answer.match(/```(?:ya?ml)?[ \t]*\n([\s\S]*?)```/);
  const text = (fenced ? fenced[1]! : /^\s*(#|name:)/.test(answer) ? answer : "").trim();
  return text ? `${text}\n` : null;
}

function named(yaml: string, name: string): string {
  return /^name:.*$/m.test(yaml) ? yaml.replace(/^name:.*$/m, `name: ${name}`) : `name: ${name}\n${yaml}`;
}

async function work(job: Draft, instruction: string, current: string | null, name: string | null, project: string | null, model: string | null): Promise<void> {
  try {
    const shown = await Promise.all(EXAMPLES.map((x) => em(["example", x])));
    if (shown.some((r) => r.code !== 0 || !r.out.trim())) throw new Error("`em` could not print its examples (is it the new build?).");
    const base = prompt(instruction, current, shown.map((r) => r.out), project);
    let ask = base;
    for (let attempt = 0; attempt < 2; attempt++) {
      const a = await omp(ask, model);
      if (!a.ok) throw new Error(a.error);
      const raw = yamlOf(a.out);
      if (!raw) throw new Error("The agent answered without a routine file.");
      const yaml = name ? named(raw, name) : raw;
      const v = await validated(yaml);
      if (v.ok) return void Object.assign(job, { state: "done", yaml, summary: v.summary });
      if (attempt === 1) return void Object.assign(job, { state: "done", yaml, problem: v.error });
      ask = `${base}\n\nYour first answer was refused by em with: ${v.error}\nYour first answer:\n\`\`\`yaml\n${yaml.trim()}\n\`\`\`\nFix it and give back the whole file.`;
    }
  } catch (err) {
    Object.assign(job, { state: "failed", error: (err as Error).message });
  }
}

/** Starts writing; one at a time, because each is a model call. `current` is the text to change, `name` the name the file has to carry, `project` the folder the routine will live in, `model` what omp is asked to use (its own default when null). */
export function startDraft(instruction: string, current: string | null, name: string | null, project: string | null = null, model: string | null = null): Done<{ id: string }> {
  const now = Date.now();
  for (const [id, j] of jobs) if (j.state !== "working" && now - j.at > KEEP_MS) jobs.delete(id);
  if (!instruction.trim() || instruction.length > MAX_WORDS) return fail(400, `Describe it in 1 to ${MAX_WORDS} characters.`);
  if (current !== null && Buffer.byteLength(current) > MAX_ROUTINE_BYTES) return fail(413, "A routine file is at most 64 KB.");
  if (name !== null && !NAME.test(name)) return fail(400, "A name is letters, digits, - and _ (up to 64).");
  if (project !== null && !isFolder(project)) return fail(400, "Name the project folder as a full path.");
  if (model !== null && !MODEL_RE.test(model)) return fail(400, "That is not a model name omp knows how to take.");
  if ([...jobs.values()].some((j) => j.state === "working")) return fail(429, "Another routine is being written; try again in a minute.");
  const job: Draft = { id: randomUUID(), state: "working", at: now };
  jobs.set(job.id, job);
  void work(job, instruction, current, name, project, model);
  return { ok: true, id: job.id };
}

export function draftState(id: string): Draft | undefined {
  return jobs.get(id);
}
