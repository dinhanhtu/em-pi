// The live router: one trained 135 M model deciding where a phone message belongs, served over the
// same /completion contract the harness measured it with (ADR-002). This module never executes: it
// answers with a proposal the person confirms, and hands the outcome to router-collect for the
// fine-tune set. The model server is owned by the host (llama-router.service); we probe and degrade.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { askModel } from "../model/steward/llama.ts";
import { AGENTS, parseDecision, type Agent, type Decision, type PanePic, type World } from "../model/steward/decision.ts";
import { indexOf, type Index } from "../model/steward/retrieve.ts";
import type { Entry } from "../model/catalog/entry.ts";
import { gatherDesk } from "./steward-desk.ts";
import { listDocs } from "./git-docs.ts";
import { projectList, projectsRoot } from "./projects.ts";
import { liveCollect, type LiveCollect, type Shown } from "./router-collect.ts";

// Measured on the :11437 steward server: a cold ~2 050-token prompt evaluates in 1.1-1.4 s
// on this CPU and generation adds ~0.2 s, so 1.5 s rejected nearly every first tap. 2.5 s
// still answers before a retype feels worthwhile and keeps the late-answer discard rule.
export const ROUTE_BUDGET_MS = 2_500;
export const HEALTH_TTL_MS = 5_000;
const CATALOG_TTL_MS = 600_000;
const PROBE_TIMEOUT_MS = 800;
const DOC_PROJECTS = 2;
const DOC_MAX = 40;

export const routerUrl = (): string => (process.env.EM_ROUTER_URL?.trim() || "http://127.0.0.1:11436").replace(/\/+$/, "");

export type OffReason = "down" | "busy" | "timeout" | "reject" | "error";

export interface RouterResult {
  state: "proposed" | "none" | "off";
  reason: OffReason | null;
  tookMs: number;
  decision: Decision | null;
  label: string | null;
  id: string;
  shown: Shown;
  /** For a show decision: the pane whose project holds the doc (its git route reads it). */
  execPane: string | null;
  /** A call on a danger "confirm" entry needs its args spelled out on the card (BL-015). */
  danger: "safe" | "confirm";
}

export interface RouterDeps {
  post?: typeof fetch;
  now?: () => number;
  collect?: LiveCollect;
  url?: string;
  port?: number;
  /** Test seam: the world as it was seen, instead of reading the live desk. */
  snapshot?: () => Promise<Snapshot>;
  /** Test seam: the budget for one model call. */
  budget?: number;
}

const emptyShown = (): Shown => ({ panes: [], projects: [], docs: [], entries: [] });

const blank = { execPane: null, danger: "safe" } as const;

// ---- catalog (built by model/catalog/build.ts; live code must not fail because it was never run)

let catalog: { entries: Entry[]; ix: Index; at: number } | null = null;

function catalogNow(now: () => number): { entries: Entry[]; ix: Index } {
  const file = join(import.meta.dir, "..", "model", "out", "catalog.json");
  if (!catalog || now() - catalog.at > CATALOG_TTL_MS) {
    let entries: Entry[] = [];
    try {
      if (existsSync(file)) entries = JSON.parse(readFileSync(file, "utf8")) as Entry[];
    } catch {
      entries = [];
    }
    catalog = { entries, ix: indexOf(entries), at: now() };
  }
  return catalog;
}

/** The world as the model is trained to see it, built fresh for this request (BL-012). */
export async function snapshotWorld(): Promise<{ world: World; docPane: Map<string, string> }> {
  const desk = await gatherDesk();
  const panes: PanePic[] = desk.panes
    .filter((p) => (AGENTS as readonly string[]).includes(p.agent))
    .map((p) => ({ id: p.paneId, project: p.folder, agent: p.agent as Agent, status: p.status, prompt: p.lastPrompt ?? "", ...(p.screen ? { screen: p.screen } : {}) }));
  const folders = [...new Set(panes.map((p) => p.project).filter(Boolean))];
  const projects = [...new Set([...(await projectList()).map((p) => p.name), ...folders])];
  const docs: string[] = [];
  const docPane = new Map<string, string>();
  for (const folder of folders.slice(0, DOC_PROJECTS)) {
    const titles = (await listDocs(join(projectsRoot(), folder))).slice(0, DOC_MAX);
    const pane = panes.find((p) => p.project === folder);
    for (const t of titles) if (pane && !docPane.has(t)) { docPane.set(t, pane.id); docs.push(t); }
  }
  const { entries } = catalogNow(Date.now);
  const world: World = { panes, projects, docs, catalog: entries };
  return { world, docPane };
}

export type Snapshot = { world: World; docPane: Map<string, string> };

// ---- the call: single flight, hard budget, answers validated against this request's snapshot

let flight: Promise<RouterResult> | null = null;
const recentMs: number[] = [];

export async function routeOnce(text: string, deps: RouterDeps = {}): Promise<RouterResult> {
  const now = deps.now ?? Date.now;
  const collect = deps.collect ?? liveCollect();
  const url = deps.url ?? routerUrl();
  const port = deps.port ?? 0;
  if (flight) return off("busy", 0, collect, text, port, now);
  const started = now();
  flight = (async (): Promise<RouterResult> => {
    let shown = emptyShown();
    let wrote = false;
    const once = Object.create(collect) as LiveCollect;
    once.record = (e) => (wrote ? "" : ((wrote = true), collect.record(e)));
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), deps.budget ?? ROUTE_BUDGET_MS);
    const post = ((u: string | URL | Request, init?: RequestInit) => (deps.post ?? fetch)(u, { ...(init ?? {}), signal: abort.signal })) as typeof fetch;
    try {
      const snap = await (deps.snapshot ?? snapshotWorld)();
      const world = snap.world;
      shown = { panes: world.panes.map((p) => p.id), projects: world.projects, docs: world.docs, entries: world.catalog.map((e) => e.id) };
      const raw = await askModel(url, text, world, indexOf(world.catalog), post);
      if (abort.signal.aborted) return finish(off("timeout", now() - started, once, text, port, now, shown), started, now);
      const took = now() - started;
      const parsed = parseDecision(raw, world);
      if (!parsed.ok) return finish(off("reject", took, once, text, port, now, shown), started, now);
      if (parsed.decision.do === "ask") return finish({ state: "none", reason: null, tookMs: took, decision: parsed.decision, label: null, id: "", shown, ...blank }, started, now);
      const id = once.record({ text, port, shown, proposed: parsed.decision as unknown as Record<string, unknown>, skip: "skip" in parsed.decision ? parsed.decision.skip : 0 });
      const d = parsed.decision;
      const execPane = d.do === "show" ? snap.docPane.get(d.doc) ?? null : null;
      const danger = d.do === "call" ? world.catalog.find((e) => e.id === d.tool)?.danger ?? "confirm" : "safe";
      return finish({ state: "proposed", reason: null, tookMs: took, decision: d, label: proposalLabel(d, world), id, shown, execPane, danger }, started, now);
    } catch (e) {
      const took = now() - started;
      const reason: OffReason = abort.signal.aborted ? "timeout" : (e as Error)?.name === "AbortError" || /fetch|connect|ECONN/i.test(String((e as Error)?.message)) ? "down" : "error";
      return finish(off(reason, took, once, text, port, now, shown), started, now);
    } finally {
      clearTimeout(timer);
    }
  })();
  try {
    return await flight;
  } finally {
    flight = null;
  }
}

const off = (reason: OffReason, tookMs: number, collect: LiveCollect, text: string, port: number, now: () => number, shown: Shown = emptyShown()): RouterResult => {
  collect.record({ text, port, shown, proposed: null, off: reason });
  return { state: "off", reason, tookMs, decision: null, label: null, id: "", shown, ...blank };
};

/** A late answer after the caller was already answered off(timeout) is dropped, never shown (BL-014). */
const finish = (r: RouterResult, started: number, now: () => number): RouterResult => {
  if (r.state !== "off") recentMs.push(now() - started); // p50 of answered routes only
  if (recentMs.length > 10) recentMs.shift();
  return r;
};

export function proposalLabel(d: Decision, w: World): string {
  if (d.do === "forward") {
    const p = w.panes.find((x) => x.id === d.pane);
    return p ? `Send to the ${p.project} ${p.agent} pane` : `Send to pane ${d.pane}`;
  }
  if (d.do === "start") return `Start ${d.agent} in ${d.project}${d.skill ? ` with ${d.skill}` : ""}`;
  if (d.do === "show") return `Open ${d.doc}`;
  if (d.do !== "call") return "Ask what they meant";
  const e = w.catalog.find((x) => x.id === d.tool);
  const args = Object.entries(d.args).map(([k, v]) => `${k}=${v}`).join(", ");
  return `Call ${e?.desc.split(" ")[0] ?? d.tool}${args ? ` (${args})` : ""}`;
}

// ---- health: one cached probe answers every client (CT-001); recovery is the next TTL

let health: { up: boolean; lastError: string | null; lastAt: number; checkedAt: number } = { up: false, lastError: "not probed", lastAt: 0, checkedAt: 0 };

export async function routerStatus(deps: RouterDeps = {}): Promise<{ up: boolean; lastError: string | null; p50Ms: number | null; lastAt: number; rows: number }> {
  const now = deps.now ?? Date.now;
  if (now() - health.checkedAt > HEALTH_TTL_MS) {
    const at = now();
    try {
      const res = await (deps.post ?? fetch)(`${deps.url ?? routerUrl()}/health`, { signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
      health = { up: res.ok, lastError: res.ok ? null : `health ${res.status}`, lastAt: at, checkedAt: at };
    } catch (e) {
      health = { up: false, lastError: String((e as Error)?.message ?? e).slice(0, 120), lastAt: at, checkedAt: at };
    }
  }
  const sorted = [...recentMs].sort((a, b) => a - b);
  return { up: health.up, lastError: health.lastError, p50Ms: sorted.length ? sorted[Math.floor(sorted.length / 2)] ?? null : null, lastAt: health.lastAt, rows: (deps.collect ?? liveCollect()).count() };
}

/** Test seam: forget cached health/catalog so suites start clean. */
export const resetRouter = (): void => {
  health = { up: false, lastError: "not probed", lastAt: 0, checkedAt: 0 };
  catalog = null;
  recentMs.length = 0;
  flight = null;
};
