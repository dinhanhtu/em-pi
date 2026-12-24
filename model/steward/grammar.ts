// A GBNF grammar that lets a decoder write only decisions parseDecision would accept: panes, projects, docs and agents from the
// closed lists, and only the tools and skills the prompt showed. The model then cannot invent an id or misspell an argument name,
// which was most of what it got wrong without this.

import type { Entry } from "../catalog/entry.ts";
import { AGENTS, ASK_WHY, MAX_SKIP, toolArgs, type World } from "./decision.ts";

/** A GBNF terminal for exactly this text as it appears inside a JSON string. */
const lit = (text: string): string => `"${text.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n")}"`;
const json = (v: string): string => lit(JSON.stringify(v));
const oneOf = (values: string[]): string => values.map(json).join(" | ");

const STR = String.raw`"\"" ([^"\\\x00-\x1f] | "\\" ["\\/bfnrt])* "\""`;
const SKIP = Array.from({ length: MAX_SKIP + 1 }, (_, n) => `"${n}"`).join(" | ");

/** `shown` is what the prompt listed; the grammar admits a tool or skill only from it. */
export function grammarFor(w: World, shown: Entry[]): string {
  const rules: string[] = [];
  const alts: string[] = ["ask"];
  const skills = shown.filter((e) => e.kind === "skill").map((e) => e.id.slice(6));
  const tools = shown.filter((e) => e.kind !== "skill");

  rules.push(`str ::= ${STR}`, `skip ::= ${SKIP}`, `skill ::= "null"${skills.length ? ` | ${oneOf(skills)}` : ""}`);
  rules.push(`ask ::= ${lit('{"do":"ask","why":')} (${oneOf([...ASK_WHY])}) "}"`);
  if (w.panes.length) {
    alts.push("forward");
    rules.push(`forward ::= ${lit('{"do":"forward","pane":')} (${oneOf(w.panes.map((p) => p.id))}) ${lit(',"skill":')} skill ${lit(',"skip":')} skip "}"`);
  }
  if (w.projects.length) {
    alts.push("start");
    rules.push(`start ::= ${lit('{"do":"start","project":')} (${oneOf(w.projects)}) ${lit(',"agent":')} (${oneOf([...AGENTS])}) ${lit(',"skill":')} skill ${lit(',"skip":')} skip "}"`);
  }
  if (w.docs.length) {
    alts.push("show");
    rules.push(`show ::= ${lit('{"do":"show","doc":')} (${oneOf(w.docs)}) "}"`);
  }
  if (tools.length) {
    alts.push("call");
    const calls = tools.map((e, i) => {
      // The training data never fills `root`: the server's default is the right one.
      const known = toolArgs(e).filter((a) => a.name !== "root");
      const need = known.filter((a) => !a.optional).map((a) => a.name);
      const may = known.filter((a) => a.optional).map((a) => a.name);
      if (known.length === 0) return `${lit(`{"do":"call","tool":${JSON.stringify(e.id)},"args":{}}`)}`;
      rules.push(...argRules(i, need, may));
      return `${lit(`{"do":"call","tool":${JSON.stringify(e.id)},"args":{`)} ${need.length ? `a${i}-0` : `(a${i}-0)?`} "}}"`;
    });
    rules.push(`call ::= ${calls.join(" | ")}`);
  }
  return [`root ::= ${alts.join(" | ")}`, ...rules].join("\n");
}

/** The members of an arguments object, in the order the person said them. Each required name must appear once, an optional one
 * may appear any number of times; state `m` is the set of required names already written. */
function argRules(i: number, need: string[], may: string[]): string[] {
  const full = (1 << need.length) - 1;
  const out: string[] = [];
  for (let m = 0; m <= full; m++) {
    const items = [...need.flatMap((_, n) => (m & (1 << n) ? [] : [`pair-${i}-${n} a${i}-end${m | (1 << n)}`])), ...may.map((k) => `${json(k)} ":" str a${i}-end${m}`)];
    if (items.length) out.push(`a${i}-${m} ::= ${items.join(" | ")}`);
    // Once every required name is in, the object may end; before that it must go on.
    out.push(`a${i}-end${m} ::= ${m !== full ? `"," a${i}-${m}` : items.length ? `("," a${i}-${m})?` : '""'}`);
  }
  need.forEach((k, n) => out.push(`pair-${i}-${n} ::= ${json(k)} ":" str`));
  return out;
}
