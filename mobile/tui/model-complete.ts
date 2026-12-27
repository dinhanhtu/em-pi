// Tab in the text client's model boxes: omp's model list (`GET /api/routines/models`, the phone's ModelField list) finishes what is
// typed, so a name like alibaba-token-plan/qwen4-max is not typed in full. One match fills the box; several fill their shared start
// and are listed under it.

import { modelMatches } from "../web/src/modelLogic.ts";
import type { Api } from "./api.ts";

export const MODELS_PATH = "/api/routines/models";
export const AGY_MODELS_PATH = "/api/routines/agy-models";

const asked = new WeakMap<Api, Promise<string[]>>();
const askedAgy = new WeakMap<Api, Promise<string[]>>();

/** agy's models, named `agy/<model>`: asked only by the box that can use them, as the phone's ModelField does, and kept like omp's. */
function loadAgyModels(api: Api): Promise<string[]> {
  let p = askedAgy.get(api);
  if (!p) {
    p = api.get<{ models?: string[] }>(AGY_MODELS_PATH).then(
      (r) => {
        const models = Array.isArray(r.models) ? r.models : [];
        if (models.length === 0) askedAgy.delete(api);
        return models;
      },
      () => (askedAgy.delete(api), []),
    );
    askedAgy.set(api, p);
  }
  return p;
}

/** omp's models and agy's: the Monitor plan's model can be either. A missing agy answer leaves omp's list whole. */
export const loadPlanModels = async (api: Api): Promise<string[]> => {
  const [omp, agy] = await Promise.all([loadModels(api), loadAgyModels(api)]);
  return [...omp, ...agy];
};

/** The server builds the list slowly and keeps it, so it is asked once per client; a failed or empty answer is asked again by the next box. */
export function loadModels(api: Api): Promise<string[]> {
  let p = asked.get(api);
  if (!p) {
    p = api.get<{ models?: string[] }>(MODELS_PATH).then(
      (r) => {
        const models = Array.isArray(r.models) ? r.models : [];
        if (models.length === 0) asked.delete(api);
        return models;
      },
      () => (asked.delete(api), []),
    );
    asked.set(api, p);
  }
  return p;
}

export interface Completion {
  text: string;
  /** How many models contain what was typed. */
  matches: number;
  /** Listed only when there is a choice to make. */
  options: string[];
}

/** What a prompt that finishes a model name keeps: the box's text, the list once it came, and what the last Tab found. */
export interface ModelTab {
  text: string;
  models?: string[];
  /** Cleared by the next key. */
  options?: string[];
  /** Why the last Tab had nothing to finish; cleared by the next key. */
  note?: string;
}

/** Tab in a model prompt: finishes `text` from the list, or says why it cannot. */
export function tabInto(b: ModelTab): void {
  if (!b.models?.length) {
    b.note = "No model list from the server yet: type the name.";
    return;
  }
  const c = completeModel(b.models, b.text);
  b.text = c.text;
  if (c.options.length > 0) b.options = c.options;
  if (c.matches === 0) b.note = "No model matches. Any name omp takes works: type it.";
}

const sharedStart = (names: string[]): string => names.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });

export function completeModel(models: string[], typed: string): Completion {
  const q = typed.trim();
  const hits = modelMatches(models, q, models.length);
  if (hits.length === 0) return { text: typed, matches: 0, options: [] };
  if (hits.length === 1) return { text: hits[0]!, matches: 1, options: [] };
  // The shared start only helps when every match begins with what was typed; a name found in the middle has no start to share.
  const start = hits.every((h) => h.toLowerCase().startsWith(q.toLowerCase())) ? sharedStart(hits) : q;
  return { text: start.length > q.length ? start : typed, matches: hits.length, options: hits };
}

const SHOWN = 8;

/** The matches under the prompt, the first few by name and the rest counted. */
export const modelOptionsRow = (options: string[]): string =>
  ` ${options.length} match: ${options.slice(0, SHOWN).join("  ")}${options.length > SHOWN ? `  +${options.length - SHOWN} more` : ""}`;
