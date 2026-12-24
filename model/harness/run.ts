// bun model/harness/run.ts [cases.jsonl [predictions.jsonl]] — replays cases through a decider and prints accuracy per decision type, how often
// the right tool was among the five the model would be shown, and how long each decision took. The decider is the rules
// baseline, or the predictions a model wrote when given as the second argument.

import { existsSync, readFileSync } from "node:fs";
import type { Entry } from "../catalog/entry.ts";
import type { Case } from "../data/case.ts";
import { expansions, type Phrasing } from "../data/calls.ts";
import { SEED } from "../data/seed.ts";
import type { Decision, World } from "../steward/decision.ts";
import { indexOf, retrieve } from "../steward/retrieve.ts";
import { rules, type Decider } from "./baseline.ts";
import { fromFile } from "./preds.ts";
import { score, summarize } from "./score.ts";

/** The catalog entry a decision rests on, if it rests on one: the tool it calls or the skill it names. */
const wanted = (d: Decision): string | null => (d.do === "call" ? d.tool : (d.do === "forward" || d.do === "start") && d.skill ? `skill ${d.skill}` : null);

const pct = (n: number, d: number): string => (d === 0 ? "   -" : `${((100 * n) / d).toFixed(0)}%`.padStart(4));

export async function run(cases: Case[], catalog: Entry[], decide: Decider, said?: Map<string, string[]>): Promise<string> {
  const ix = indexOf(catalog, said);
  const scores = [];
  const ms: number[] = [];
  let recallN = 0;
  let recallHit = 0;
  for (const c of cases) {
    const w: World = { ...c.scene, catalog };
    const t0 = performance.now();
    const got = await decide(c, w, ix);
    ms.push(performance.now() - t0);
    scores.push(score(c, got, w));
    const want = wanted(c.expect);
    if (want) {
      recallN++;
      recallHit += +retrieve(ix, c.message).some((e) => e.id === want);
    }
  }
  const rows = summarize(scores);
  const lines = ["type      n  exact  kind  invalid  unsafe"];
  for (const [k, r] of Object.entries(rows)) lines.push(`${k.padEnd(8)}${String(r.n).padStart(4)}  ${pct(r.exact, r.n)}  ${pct(r.sameKind, r.n)}   ${pct(r.invalid, r.n)}    ${r.unsafe}`);
  ms.sort((a, b) => a - b);
  lines.push(`retrieval recall@5 on tool/skill cases: ${pct(recallHit, recallN)} (${recallHit}/${recallN})`);
  lines.push(`latency p50 ${ms[Math.floor(ms.length / 2)]!.toFixed(1)} ms, p95 ${ms[Math.floor(ms.length * 0.95)]!.toFixed(1)} ms`);
  return lines.join("\n");
}

if (import.meta.main) {
  const file = process.argv[2];
  const catalog = JSON.parse(readFileSync(new URL("../out/catalog.json", import.meta.url), "utf8")) as Entry[];
  const cases = file && existsSync(file) ? (readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)) as Case[]) : SEED;
  const phr = JSON.parse(readFileSync(new URL("../data/phrasings.json", import.meta.url), "utf8")) as Phrasing[];
  console.log(await run(cases, catalog, process.argv[3] ? fromFile(process.argv[3]) : rules, expansions(phr)));
}
