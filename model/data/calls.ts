// Training cases for tools and skills, from the sentences written for each catalog entry. A phrasing carries `{arg}` slots;
// code fills them from the scene, so the answer's pane and arguments are exact and the model never learns a value by heart.

import type { Entry } from "../catalog/entry.ts";
import { toolArgs, type Decision, type Scene } from "../steward/decision.ts";
import type { Case } from "./case.ts";
import { makeScene, pick } from "./label.ts";

export interface Phrasing {
  id: string;
  en: string[];
  vi: string[];
}

const WORDS = ["nightly", "backup", "report", "sync", "cleanup", "digest", "export", "billing", "search", "login"];
const PATHS = ["src/app.ts", "README.md", "docs/plan.md", "server/index.ts", "tests/api.test.ts"];
const SENTENCES = ["rebase on main first", "run the tests and report", "check the failing build", "summarise what changed today"];

/** What a slot becomes in the sentence and in the call. `id` is said as a project and sent as that project's pane. */
function fill(name: string, scene: Scene, r: () => number): { said: string; value: string } {
  const pane = pick(r, scene.panes);
  switch (name) {
    case "id":
      return { said: pane.project, value: pane.id };
    case "project":
      return { said: pick(r, scene.projects), value: "" };
    case "text":
    case "message":
      return { said: pick(r, SENTENCES), value: "" };
    case "path":
    case "file":
      return { said: pick(r, PATHS), value: "" };
    case "days":
    case "n":
    case "limit":
      return { said: String(1 + Math.floor(r() * 30)), value: "" };
    default:
      return { said: pick(r, WORDS), value: "" };
  }
}

/** Every third sentence of each language only feeds the retriever, so no training or dev case is a sentence the retriever has already seen word for word. */
const forIndex = (_: string, i: number): boolean => i % 3 === 0;
export const spoken = (p: Phrasing): string[] => [...p.en.filter((s, i) => !forIndex(s, i)), ...p.vi.filter((s, i) => !forIndex(s, i))];
export const expansions = (all: Phrasing[]): Map<string, string[]> => new Map(all.map((p) => [p.id, [...p.en.filter(forIndex), ...p.vi.filter(forIndex)]]));

const slots = (sentence: string): string[] => [...sentence.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);

/** Why a set of phrasings cannot be trusted: an id not in the catalog, a missing required slot, a slot the entry does not have. */
export function checkPhrasings(all: Phrasing[], catalog: Entry[]): string[] {
  const errors: string[] = [];
  const byId = new Map(catalog.map((e) => [e.id, e]));
  for (const p of all) {
    const e = byId.get(p.id);
    if (!e) {
      errors.push(`${p.id}: not in the catalog`);
      continue;
    }
    const known = e.kind === "skill" ? [] : toolArgs(e).filter((a) => a.name !== "root");
    for (const s of [...p.en, ...p.vi]) {
      const used = slots(s);
      for (const a of known) if (!a.optional && !used.includes(a.name)) errors.push(`${p.id}: "${s}" lacks {${a.name}}`);
      for (const u of used) if (!known.some((a) => a.name === u)) errors.push(`${p.id}: "${s}" has unknown {${u}}`);
    }
  }
  return errors;
}

function toolCase(e: Entry, sentence: string, scene: Scene, r: () => number, id: string): Case {
  const args: Record<string, string> = {};
  let message = sentence;
  for (const name of new Set(slots(sentence))) {
    const f = fill(name, scene, r);
    message = message.replaceAll(`{${name}}`, f.said);
    args[name] = f.value || f.said;
  }
  return { id, message, scene, expect: { do: "call", tool: e.id, args }, source: "template" };
}

/** A skill sentence names no project, so it is placed three ways: in a named project, bare with one pane, bare among several. */
function skillCases(e: Entry, sentence: string, scene: Scene, r: () => number, id: string): Case[] {
  const skill = e.id.slice(6);
  const named = pick(r, scene.projects);
  const pane = scene.panes.find((p) => p.project === named);
  const form = pick(r, [`in ${named}, ${sentence}`, `${named}: ${sentence}`, `${sentence} (${named})`, `${sentence} in ${named}`, `${sentence} for ${named}`, `${sentence} on ${named}`, `ở ${named}, ${sentence}`, `${sentence} trong ${named}`]);
  const target: Decision = pane ? { do: "forward", pane: pane.id, skill, skip: 0 } : { do: "start", project: named, agent: "omp", skill, skip: 0 };
  const out: Case[] = [{ id: `${id}-in`, message: form, scene, expect: target, source: "template" }];
  if (scene.panes.length === 1) out.push({ id: `${id}-one`, message: sentence, scene, expect: { do: "forward", pane: scene.panes[0]!.id, skill, skip: 0 }, source: "template" });
  else out.push({ id: `${id}-which`, message: sentence, scene, expect: { do: "ask", why: "which_pane" }, source: "template" });
  return out;
}

export function callCases(all: Phrasing[], catalog: Entry[], r: () => number, keep: (sentence: string) => boolean, prompts: readonly string[], copies = 1): Case[] {
  const byId = new Map(catalog.map((e) => [e.id, e]));
  const out: Case[] = [];
  for (const p of all) {
    const e = byId.get(p.id)!;
    spoken(p).filter(keep).forEach((sentence, i) => {
      // The same sentence meets a different scene each time, so the answer cannot be tied to one set of panes.
      for (let k = 0; k < copies; k++) {
        const scene = makeScene(r, prompts);
        const id = `c-${p.id.replace(/\W+/g, "-")}-${i}-${k}`;
        if (e.kind === "skill") out.push(...skillCases(e, sentence, scene, r, id));
        else out.push(toolCase(e, sentence, scene, r, id));
      }
    });
  }
  return out;
}
