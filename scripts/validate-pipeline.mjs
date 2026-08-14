#!/usr/bin/env node
// Structural gate for pipeline.json.
//
// Deliberately dependency-free: it asserts the invariants a JSON Schema cannot
// express (acyclicity, cross-references into skills/, gate-phase validity)
// rather than re-checking types the schema already covers.
import { readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ISOLATIONS = new Set(["shared", "worktree", "fresh"]);
// Mirrors `em validate` and skills/sdd-validate/SKILL.md.
const VALIDATE_PHASES = new Set(["spec", "plan", "testcases", "tasks"]);

const errors = [];
const fail = (msg) => errors.push(msg);

const pipelinePath = join(root, "pipeline.json");
let pipeline;
try {
  pipeline = JSON.parse(readFileSync(pipelinePath, "utf8"));
} catch (err) {
  console.error(`pipeline.json: unparseable — ${err.message}`);
  process.exit(1);
}

for (const field of ["name", "version", "stages"]) {
  if (pipeline[field] === undefined) fail(`missing required top-level field '${field}'`);
}
if (!Array.isArray(pipeline.stages) || pipeline.stages.length === 0) {
  console.error("pipeline.json: 'stages' must be a non-empty array");
  process.exit(1);
}

if (pipeline.sharedMcp && !existsSync(join(root, pipeline.sharedMcp))) {
  fail(`sharedMcp '${pipeline.sharedMcp}' does not exist`);
}

const byId = new Map();
for (const [i, stage] of pipeline.stages.entries()) {
  const where = stage.id ? `stage '${stage.id}'` : `stages[${i}]`;
  if (!stage.id) fail(`${where}: missing 'id'`);
  if (!stage.skill) fail(`${where}: missing 'skill'`);
  if (stage.id && byId.has(stage.id)) fail(`${where}: duplicate stage id`);
  if (stage.id) byId.set(stage.id, stage);

  if (stage.isolation !== undefined && !ISOLATIONS.has(stage.isolation)) {
    fail(`${where}: isolation '${stage.isolation}' not one of ${[...ISOLATIONS].join(", ")}`);
  }

  // A stage naming a skill that has no body is a silently dead stage.
  if (stage.skill) {
    const skillFile = join(root, "skills", stage.skill, "SKILL.md");
    if (!existsSync(skillFile)) {
      fail(`${where}: skill '${stage.skill}' has no skills/${stage.skill}/SKILL.md`);
    } else if (statSync(skillFile).size === 0) {
      fail(`${where}: skill '${stage.skill}' SKILL.md is empty`);
    }
  }

  // Gate phases must be ones the validator actually accepts.
  if (typeof stage.gate === "string") {
    for (const m of stage.gate.matchAll(/\bsdd-validate\s+(\S+)\s+(\S+)/g)) {
      const phase = m[2];
      if (!VALIDATE_PHASES.has(phase)) {
        fail(
          `${where}: gate phase '${phase}' is invalid; expected one of ${[...VALIDATE_PHASES].join(", ")}`,
        );
      }
    }
  }
}

for (const stage of pipeline.stages) {
  for (const dep of stage.dependsOn ?? []) {
    if (!byId.has(dep)) fail(`stage '${stage.id}': dependsOn unknown stage '${dep}'`);
  }
}

// Cycle detection over the dependency edges (white/grey/black DFS).
const state = new Map();
const stack = [];
const visit = (id) => {
  if (state.get(id) === "black") return;
  if (state.get(id) === "grey") {
    fail(`dependency cycle: ${[...stack.slice(stack.indexOf(id)), id].join(" -> ")}`);
    return;
  }
  state.set(id, "grey");
  stack.push(id);
  for (const dep of byId.get(id)?.dependsOn ?? []) {
    if (byId.has(dep)) visit(dep);
  }
  stack.pop();
  state.set(id, "black");
};
for (const id of byId.keys()) visit(id);

if (errors.length > 0) {
  console.error(`pipeline lint: ${pipeline.stages.length} stages, ${errors.length} error(s)\n`);
  for (const e of errors) console.error(`  [pipeline] ${e}`);
  process.exit(1);
}
console.log(`pipeline lint: ${pipeline.stages.length} stages, 0 errors`);
