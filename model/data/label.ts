// Labels a message with the decision that is right for it. English "tell X to ..." is labelled by mobile/tell.ts itself, the
// code the product already trusts; phrasings it cannot read (Vietnamese, "X, do ...") are labelled by how they were built.

import { resolveTell, type TellPane } from "../../mobile/tell.ts";
import type { Decision, PanePic, Scene } from "../steward/decision.ts";
import type { Case } from "./case.ts";

export interface Labelled {
  decision: Decision;
  text?: string;
}

/** The number of leading words that `text` leaves out of `message`; null when `text` is not the message's end. */
export function skipOf(message: string, text: string): number | null {
  const words = message.trim().split(/\s+/);
  const tail = text.trim().split(/\s+/).length;
  return words.slice(words.length - tail).join(" ") === text.trim() ? words.length - tail : null;
}

const asTell = (p: PanePic): TellPane => ({ paneId: p.id, name: p.project, folder: p.project });

/** What `tell` would do with the words: forward to a pane, start omp in a project with none, or ask which pane. Null when the words are no command. */
export function labelTell(message: string, scene: Scene): Labelled | null {
  const found = resolveTell(message, scene.panes.map(asTell));
  const skip = (text: string): number => skipOf(message, text) ?? 0;
  if (found.kind === "match") return { decision: { do: "forward", pane: found.pane.paneId, skill: null, skip: skip(found.text) }, text: found.text };
  if (found.kind === "ambiguous") return { decision: { do: "ask", why: "which_pane" } };
  const idle = scene.projects.filter((p) => !scene.panes.some((x) => x.project === p)).map((p): TellPane => ({ paneId: p, name: p, folder: p }));
  const start = resolveTell(message, idle, undefined, false);
  return start.kind === "match" ? { decision: { do: "start", project: start.pane.paneId, agent: "omp", skill: null, skip: skip(start.text) }, text: start.text } : null;
}

/** Deterministic, so a dataset can be rebuilt byte for byte. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

// Neutral names in the shapes real folders have: one word, hyphenated, with a version, and two that share a first word.
export const PROJECT_POOL = ["atlas", "nimbus", "orchid", "harbor", "blue-lake", "api-gateway", "web-app", "pay-core", "pay-portal", "lantern-v2", "quartz", "meadow", "em-pi", "em", "pcnode", "sonus"] as const;
// Every scene lists docs, as the real workspace does, so the model cannot learn that a DOCS block means "show".
export const DOC_TITLES = ["Routines", "Phone dashboard", "Steward model", "Monitor", "Remote control plane", "Voice input", "PC peripherals", "Autopilot rules", "Release notes", "Troubleshooting"];
const STATUS = ["idle", "idle", "working", "working", "attention"] as const;

export function makeScene(r: () => number, prompts: readonly string[], opts: { panes?: number; extra?: number } = {}): Scene {
  const pool = [...PROJECT_POOL].sort(() => r() - 0.5);
  const n = opts.panes ?? 1 + Math.floor(r() * 5);
  const panes = pool.slice(0, n).map((project, i): PanePic => ({ id: `%${10 + i * 7}`, project, agent: pick(r, ["omp", "omp", "claude", "agy"] as const), status: pick(r, STATUS), prompt: pick(r, prompts) }));
  const docs = [...DOC_TITLES].sort(() => r() - 0.5).slice(0, 2 + Math.floor(r() * 4));
  return { panes, projects: pool.slice(0, n + (opts.extra ?? 3)), docs };
}

const EN = ["tell {n} to {p}", "ask {n} to {p}", "please tell {n} {p}", "have {n} {p}", "tell the {n} agent {p}"];
// Phrasings mobile/tell.ts does not read. The label is the pane or project the words name, by construction.
const OTHER = ["bảo {n} {p}", "nhờ {n} {p}", "nói với {n} là {p}", "{n}, {p}", "send {n} this: {p}", "in {n}: {p}", "ask the {n} agent to {p}", "get {n} to {p}", "let the {n} agent know: {p}", "yêu cầu {n} {p}", "bảo agent {n} {p}", "gửi {n}: {p}", "hey {n}, {p}"];
const START = ["mở {n} rồi {p}", "open {n} and {p}", "start an agent in {n} and {p}", "go to {n} and {p}", "vào {n} rồi {p}"];
/** `{a}` is the agent the person names; the same forms start omp when no agent is named. */
export const START_WITH = ["start {a} in {n} and {p}", "open {a} in {n}: {p}", "launch {a} on {n}, {p}", "mở {a} ở {n} rồi {p}", "chạy {a} trong {n} và {p}", "use {a} in {n} to {p}"];
export const AGENT_WORDS = ["omp", "claude", "agy"] as const;

// A bare reply goes to the pane that is asking only when it answers; "commit and push" with an agent asking elsewhere has no owner.
export const ANSWER = /^(?:yes|no|ok|okay|sure|yep|nope|y|n|go ahead|go on|do it|continue|proceed|approve|có|không|đồng ý|được)\b/i;

const fill = (t: string, n: string, p: string, a = "omp"): string => t.replace("{n}", n).replace("{p}", p).replace("{a}", a);
const spoken = (project: string, r: () => number): string => (r() < 0.3 ? project.replace(/-/g, " ") : project);

/** Cases for one payload: some a named pane, some a project with no pane, some words with no one named. */
export function casesFor(payload: string, scene: Scene, r: () => number, id: string): Case[] {
  const out: Case[] = [];
  const target = pick(r, scene.panes);
  const sameProject = scene.panes.filter((p) => p.project === target.project).length;
  const name = spoken(target.project, r);
  const english = fill(pick(r, EN), name, payload);
  const said = labelTell(english, scene);
  const dropped = said?.text === undefined ? null : skipOf(english, said.text);
  // Only keep it if mobile/tell.ts reads it back the way it was built: a mismatch is a loose name, not a label to learn.
  if (said?.decision.do === "forward" && said.decision.pane === target.id && sameProject === 1 && dropped !== null) out.push({ id: `${id}-tell`, message: english, scene, expect: said.decision, text: said.text, source: "tell" });
  if (sameProject === 1) {
    const other = fill(pick(r, OTHER), name, payload);
    out.push({ id: `${id}-other`, message: other, scene, expect: { do: "forward", pane: target.id, skill: null, skip: skipOf(other, payload) ?? 0 }, text: payload, source: "template" });
  }
  const idle = scene.projects.find((p) => !scene.panes.some((x) => x.project === p));
  if (idle) {
    const start = fill(pick(r, START), idle, payload);
    out.push({ id: `${id}-start`, message: start, scene, expect: { do: "start", project: idle, agent: "omp", skill: null, skip: skipOf(start, payload) ?? 0 }, text: payload, source: "template" });
  }
  if (idle) {
    const agent = pick(r, AGENT_WORDS);
    const named = fill(pick(r, START_WITH), idle, payload, agent);
    out.push({ id: `${id}-agent`, message: named, scene, expect: { do: "start", project: idle, agent, skill: null, skip: skipOf(named, payload) ?? 0 }, text: payload, source: "template" });
  }
  const asking = scene.panes.filter((p) => p.status === "attention");
  const bare = scene.panes.length === 1 ? scene.panes[0] : asking.length === 1 && ANSWER.test(payload) ? asking[0] : null;
  if (bare) out.push({ id: `${id}-bare`, message: payload, scene, expect: { do: "forward", pane: bare.id, skill: null, skip: 0 }, text: payload, source: "template" });
  else if (scene.panes.length > 1) out.push({ id: `${id}-which`, message: payload, scene, expect: { do: "ask", why: "which_pane" }, source: "template" });
  return out;
}
