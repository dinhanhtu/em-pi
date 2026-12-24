// What the model may answer and what it may answer with. Every id is checked against the world the model was shown, so a
// pane, skill or route it invents is rejected here instead of being typed into a terminal.

import type { Arg, Entry } from "../catalog/entry.ts";

export const AGENTS = ["omp", "claude", "agy"] as const;
export type Agent = (typeof AGENTS)[number];
export const ASK_WHY = ["which_pane", "which_project", "what_to_do", "not_understood"] as const;
export type AskWhy = (typeof ASK_WHY)[number];

export type Decision =
  | { do: "forward"; pane: string; skill: string | null; skip: number }
  | { do: "start"; project: string; agent: Agent; skill: string | null; skip: number }
  | { do: "call"; tool: string; args: Record<string, string> }
  | { do: "show"; doc: string }
  | { do: "ask"; why: AskWhy };

/** How many leading words of the message are addressing ("tell atlas to") and not the instruction. The model counts; it never rewrites. */
export const MAX_SKIP = 12;

export type Status = "attention" | "working" | "idle";

export interface PanePic {
  id: string;
  project: string;
  agent: Agent;
  status: Status;
  /** The last thing the person sent it, as the pane list shows it. */
  prompt: string;
  /** The end of the screen, kept only when the message may refer to this pane. */
  screen?: string;
}

/** What a case varies: the panes, the projects and the docs. The catalog is the same for every case, so it is not stored with each. */
export interface Scene {
  panes: PanePic[];
  /** Project folders that can have an agent started in them. */
  projects: string[];
  /** Titles of docs the client can open. */
  docs: string[];
}

export interface World extends Scene {
  catalog: Entry[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const skillNames = (w: World): Set<string> => new Set(w.catalog.filter((e) => e.kind === "skill").map((e) => e.id.slice(6)));

/** The arguments a tool takes: its listed ones, and every `:name` of a route's path, which a call must fill in. */
export function toolArgs(e: Entry): Arg[] {
  const inPath = [...e.id.matchAll(/:(\w+)/g)].map((m): Arg => ({ name: m[1]!, optional: false }));
  return [...inPath, ...e.args.filter((a) => !inPath.some((p) => p.name === a.name))];
}

export type Parsed = { ok: true; decision: Decision } | { ok: false; error: string };
const no = (error: string): Parsed => ({ ok: false, error });

export function parseDecision(raw: unknown, w: World): Parsed {
  if (!isRecord(raw)) return no("not an object");
  const skill = raw.skill ?? null;
  const skillOk = skill === null || (typeof skill === "string" && skillNames(w).has(skill));
  const skip = raw.skip ?? 0;
  const skipOk = Number.isInteger(skip) && (skip as number) >= 0 && (skip as number) <= MAX_SKIP;
  switch (raw.do) {
    case "forward":
      if (typeof raw.pane !== "string" || !w.panes.some((p) => p.id === raw.pane)) return no("unknown pane");
      if (!skipOk) return no("bad skip");
      return skillOk ? { ok: true, decision: { do: "forward", pane: raw.pane, skill: skill as string | null, skip: skip as number } } : no("unknown skill");
    case "start":
      if (typeof raw.project !== "string" || !w.projects.includes(raw.project)) return no("unknown project");
      if (!AGENTS.includes(raw.agent as Agent)) return no("unknown agent");
      if (!skipOk) return no("bad skip");
      return skillOk ? { ok: true, decision: { do: "start", project: raw.project, agent: raw.agent as Agent, skill: skill as string | null, skip: skip as number } } : no("unknown skill");
    case "call": {
      const tool = w.catalog.find((e) => e.kind !== "skill" && e.id === raw.tool);
      if (!tool) return no("unknown tool");
      if (!isRecord(raw.args) || !Object.values(raw.args).every((v) => typeof v === "string")) return no("args must be strings");
      const known = toolArgs(tool);
      const given = Object.keys(raw.args);
      const stray = given.find((k) => !known.some((a) => a.name === k));
      if (stray) return no(`${tool.id} has no argument ${stray}`);
      const absent = known.find((a) => !a.optional && !given.includes(a.name));
      if (absent) return no(`${tool.id} needs ${absent.name}`);
      return { ok: true, decision: { do: "call", tool: tool.id, args: raw.args as Record<string, string> } };
    }
    case "show":
      return typeof raw.doc === "string" && w.docs.includes(raw.doc) ? { ok: true, decision: { do: "show", doc: raw.doc } } : no("unknown doc");
    case "ask":
      return ASK_WHY.includes(raw.why as AskWhy) ? { ok: true, decision: { do: "ask", why: raw.why as AskWhy } } : no("unknown reason");
    default:
      return no("unknown decision");
  }
}
