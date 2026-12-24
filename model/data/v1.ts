// bun model/data/v1.ts — dataset v1 for the first fine-tune: your typed messages (scrubbed) as the phrasing of forward, start and
// ask cases, plus tool, skill, doc and "cannot act" cases from the written sentences. Writes model/out/sft-{train,dev}.jsonl.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Entry } from "../catalog/entry.ts";
import { build, isDev, scrubOptions } from "./build.ts";
import { callCases, checkPhrasings, expansions, type Phrasing } from "./calls.ts";
import type { Case } from "./case.ts";
import { rng } from "./label.ts";
import { miscCases } from "./misc.ts";
import { toRow } from "./sft.ts";
import { indexOf } from "../steward/retrieve.ts";
import { typedMessages } from "./sessions.ts";

const OUT = new URL("../out/", import.meta.url).pathname;
const PHRASINGS = new URL("./phrasings.json", import.meta.url).pathname;

/** At most `n` of the cases, spread evenly over their kinds so no kind drowns the others. */
export function balanced(cs: Case[], n: number, r: () => number): Case[] {
  const by = new Map<string, Case[]>();
  for (const c of cs) by.set(c.expect.do, [...(by.get(c.expect.do) ?? []), c]);
  const share = Math.ceil(n / by.size);
  return [...by.values()].flatMap((g) => g.sort(() => r() - 0.5).slice(0, share));
}

export function assemble(typed: { train: Case[]; dev: Case[] }, phr: Phrasing[], catalog: Entry[], prompts: string[]) {
  const r = rng(11);
  const train = [...balanced(typed.train, 9000, r), ...callCases(phr, catalog, r, (s) => !isDev(s), prompts, 3), ...miscCases(1200, r, prompts)];
  const dev = [...balanced(typed.dev, 600, r), ...callCases(phr, catalog, r, isDev, prompts), ...miscCases(120, r, prompts)];
  return { train: train.sort(() => r() - 0.5), dev: dev.sort(() => r() - 0.5) };
}

if (import.meta.main) {
  const catalog: Entry[] = JSON.parse(readFileSync(join(OUT, "catalog.json"), "utf8"));
  const phr: Phrasing[] = JSON.parse(readFileSync(PHRASINGS, "utf8"));
  const bad = checkPhrasings(phr, catalog);
  if (bad.length) throw new Error(`${bad.length} bad phrasings, first: ${bad[0]}`);
  const typed = await typedMessages();
  const opts = scrubOptions([...new Set([...typed.map((t) => t.project), ...readdirSync(join(homedir(), "Develop"))])]);
  const t = build(typed, opts);
  const prompts = t.clean.slice(0, 300);
  const { train, dev } = assemble(t, phr, catalog, prompts);
  const ix = indexOf(catalog, expansions(phr));
  const byId = new Map(catalog.map((e) => [e.id, e]));
  const write = (name: string, cs: Case[], training: boolean): void =>
    writeFileSync(join(OUT, name), cs.map((c) => JSON.stringify(toRow(c, catalog, ix, training, byId))).join("\n") + "\n");
  write("sft-train.jsonl", train, true);
  write("sft-dev.jsonl", dev, false);
  writeFileSync(join(OUT, "sft-dev-cases.jsonl"), dev.map((c) => JSON.stringify(c)).join("\n") + "\n");
  const kinds = (cs: Case[]): string => JSON.stringify(Object.fromEntries([...new Set(cs.map((c) => c.expect.do))].map((k) => [k, cs.filter((c) => c.expect.do === k).length])));
  console.log(`train ${train.length} ${kinds(train)}\ndev ${dev.length} ${kinds(dev)}`);
}
