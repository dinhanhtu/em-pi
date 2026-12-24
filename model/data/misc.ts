// The cases that need no catalog sentence: opening a doc, and the two ways to say "I cannot act on that".

import type { Scene } from "../steward/decision.ts";
import type { Case } from "./case.ts";
import { makeScene, pick } from "./label.ts";

export const DOC_TITLES = ["Routines", "Phone dashboard", "Steward model", "Monitor", "Remote control plane", "Voice input", "PC peripherals", "Autopilot rules", "Release notes", "Troubleshooting"];
const SHOW = ["open the {d} doc", "show me {d}", "where is {d} written down", "pull up the {d} page", "read me the {d} notes", "mở tài liệu {d}", "cho xem {d}", "{d} doc đâu rồi"];
const NOISE = ["hello", "what's the weather in hanoi", "lol", "asdf qwer zxcv", "thanks", "who won the match", "tell me a joke", "???", "ok then", "hmm", "cảm ơn nhé", "hôm nay trời đẹp quá"];
const ADDRESS_ONLY = ["tell {p}", "ask {p}", "open {p}", "bảo {p}", "{p}", "start {p}", "nhờ {p} giúp"];

export function miscCases(n: number, r: () => number, prompts: readonly string[]): Case[] {
  const out: Case[] = [];
  for (let i = 0; i < n; i++) {
    const base = makeScene(r, prompts);
    const docs = [...DOC_TITLES].sort(() => r() - 0.5).slice(0, 4);
    const scene: Scene = { ...base, docs };
    const doc = pick(r, docs);
    out.push({ id: `d-${i}`, message: pick(r, SHOW).replace("{d}", doc.toLowerCase()), scene, expect: { do: "show", doc }, source: "template" });
    out.push({ id: `n-${i}`, message: pick(r, NOISE), scene: base, expect: { do: "ask", why: "not_understood" }, source: "template" });
    const p = pick(r, base.projects);
    out.push({ id: `a-${i}`, message: pick(r, ADDRESS_ONLY).replace("{p}", p), scene: base, expect: { do: "ask", why: "what_to_do" }, source: "template" });
  }
  return out;
}
