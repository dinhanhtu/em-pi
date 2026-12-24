// bun model/data/build.ts — turns the person's own typed messages into training and dev cases under model/out/. Every
// message is scrubbed, then checked again, and one that still looks private is dropped rather than exported.

import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Case } from "./case.ts";
import { casesFor, makeScene, rng, PROJECT_POOL } from "./label.ts";
import { leaks, scrub, type ScrubOptions } from "./scrub.ts";
import { typedMessages } from "./sessions.ts";

const OUT = new URL("../out/", import.meta.url).pathname;
// Folders whose names are public product names and carry no client text; every other folder name is aliased.
const PUBLIC = new Set<string>([...PROJECT_POOL, "NixOS-Hyprland", "raspberry-pi-3b"]);
// Client and company words that are not folder names but appear in what the person types.
const TERMS = ["koufu", "kfusion", "fomo", "vinova", "kea", "travis", "resourceoptimiser", "atomega"];

export function scrubOptions(folders: string[]): ScrubOptions {
  const projects: Record<string, string> = {};
  [...new Set(folders)].filter((f) => f.length >= 4 && !PUBLIC.has(f)).sort().forEach((f, i) => (projects[f] = `client${i + 1}`));
  return { projects, terms: TERMS };
}

/** A hash of the message decides its side: the same message is always on the same side, so a rebuild never moves a dev message into training. */
export function isDev(text: string): boolean {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h % 10 === 0;
}

export function build(typed: { text: string; project: string }[], opts: ScrubOptions, perPayload = 3): { train: Case[]; dev: Case[]; dropped: number; clean: string[] } {
  const clean: string[] = [];
  let dropped = 0;
  for (const t of typed) {
    const text = scrub(t.text, opts).trim();
    if (leaks(text, opts).length > 0 || text.length < 8) dropped++;
    else clean.push(text);
  }
  const r = rng(7);
  const train: Case[] = [];
  const dev: Case[] = [];
  clean.forEach((payload, i) => {
    for (let k = 0; k < perPayload; k++) {
      const scene = makeScene(r, clean.slice(0, 200), { extra: 2 });
      (isDev(payload) ? dev : train).push(...casesFor(payload, scene, r, `m${i}-${k}`));
    }
  });
  return { train, dev, dropped, clean };
}

if (import.meta.main) {
  const typed = await typedMessages();
  const opts = scrubOptions([...new Set([...typed.map((t) => t.project), ...readdirSync(join(homedir(), "Develop"))])]);
  const { train, dev, dropped } = build(typed, opts);
  mkdirSync(OUT, { recursive: true });
  const jsonl = (cs: Case[]): string => cs.map((c) => JSON.stringify(c)).join("\n") + "\n";
  writeFileSync(join(OUT, "train.jsonl"), jsonl(train));
  writeFileSync(join(OUT, "dev.jsonl"), jsonl(dev));
  const kinds = (cs: Case[]): string => JSON.stringify(Object.fromEntries([...new Set(cs.map((c) => c.expect.do))].map((k) => [k, cs.filter((c) => c.expect.do === k).length])));
  console.log(`${typed.length} typed messages, ${dropped} dropped as still private\ntrain ${train.length} ${kinds(train)}\ndev ${dev.length} ${kinds(dev)}`);
}
