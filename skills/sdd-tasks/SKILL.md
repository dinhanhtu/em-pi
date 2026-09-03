---
name: sdd-tasks
description: Decompose plan into granular task checklist with dependencies
tags: [sdd, tasks, breakdown]
---

Break an implementation plan into a granular task checklist.

## Instructions

1. Use `mcp_run` to read the plan: `cat specs/{feature-slug}/plan.md`
2. Use `mcp_run` to read the spec: `cat specs/{feature-slug}/spec.md`
3. Run `em template tasks` (shell — mcp_run cannot run em) to read the tasks template
4. Use `search_project` to understand current codebase patterns for accurate task scoping

## Feature to decompose

$ARGUMENTS

If this is a feature slug, read from `specs/{slug}/`. If a description, find the matching spec first.

## What to produce

A `tasks.md` following the template format:
- Tasks grouped by phase (Setup, then one phase per User Story, then Polish)
- Each task has a globally-unique ID `{PROJ}-{FEAT}-{LAYER}-{NNN}`: `- [ ] CKK-AUTH-BE-001 [P?] [US#?] Description in file/path.js`
- `[P]` marks tasks that can run in parallel (different files, no dependencies)
- `[US1]`, `[US2]` tags link tasks to user stories
- `[CT:<id>]` tags link a task to the interface contract it implements (e.g. `[CT:CKK-AUTH-CT-001]`)
- Sub-tasks: a task too big for one sitting splits into children by appending `.N` to its id (`CKK-AUTH-BE-008.1`), listed indented under the parent; the dashboard nests them and rolls status up
- Checkpoints after each phase for validation
- Dependency and execution order section at the bottom

## Reuse Table (required in every tasks.md)

Carry the Reuse Table forward from `plan.md` into `tasks.md`. If the plan already has one, copy it
as-is (or update it for any new elements added during task breakdown). If there is no plan Reuse
Table, generate one by running `em inventory` and classifying each element:

```markdown
## Reuse Table

| Element | Decision | Target (inventory id) | Justification (required for NEW) |
|---------|----------|------------------------|-----------------------------------|
| validate() | REUSE | validate_phase_artifact@rust-core/src/validate/mod.rs | — |
| MyNewHelper | NEW | — | no existing helper normalises this input format |
```

For features with nothing reusable: `Reuse Table: none (no reusable elements)`

**The `em validate <slug> tasks` gate blocks** if the table is absent (no `none` marker) or any
`NEW` row has an empty justification.

## UI Stub Coverage (mandatory check before writing tasks)

Before writing any task, read `plan.md`'s `## UI Stubs` section. For every stub row:

1. **Emit a BE task** — extend or create the backend endpoint/query so it returns the needed data.
   Tag `[BE]`, reference the contract if one exists `[CT:...]`.
2. **Emit a FE task** — replace the hardcoded stub/placeholder in the component with real data from
   the hook/query. Tag `[FE]`, mark `[P]` if it can run in parallel with the BE task once the
   contract is frozen.
3. **Emit a QA task** — verify the wired component renders real data and the stub is gone.

If `plan.md` has no `## UI Stubs` section but the feature touches UI, run the stub check yourself:
search the codebase for components rendering static placeholder strings, hardcoded fallback
constants, empty component bodies, or `// TODO: fetch` comments — treat each as a stub that needs
the BE+FE+QA triple.

A tasks.md that covers a feature with known UI stubs but omits BE or FE wiring tasks is
**incomplete** — do not mark the phase done.

## Rules

- Task IDs follow `{PROJ}-{FEAT}-{LAYER}-{NNN}` — PROJ from `specs/constitution.md`, FEAT from the spec front matter, LAYER ∈ BE/FE/AND/IOS/INFRA/DATA/QA/DOC; the NNN counter resets per (FEAT, LAYER). See the ID Scheme block in tasks-template.md
- **Include estimates on every task**: append `(~Nm, ~Nk tok, human ~Nh)` using the Estimation Reference table in tasks-template.md. First determine the project type (single-stack vs full-stack/multi-repo) from `specs/constitution.md` or the presence of multiple `package.json`/`Cargo.toml` files. Then apply the matching per-task base from the template + any multipliers (×3 external API, ×2 cross-layer, ×1.5 schema migration). Add a phase summary line at the end of each phase: `**Phase estimate**: ~N tasks, ~Nm AI time, ~Nk tokens, human ~Nh`. Add a feature total at the bottom including pipeline overhead (+45k single-stack, +75k full-stack)
- Each task should be completable in under 30 minutes
- If a task is too big, split it
- Mark parallel opportunities aggressively — independent file changes can always be parallel
- **Homogeneous sweep — group, don't split**: ≥3 call sites in one file get the same mechanical transform (e.g. `fn(prisma, ids, epoch, end)` → `fn(prisma, bounds)`) → emit **one** `[sweep]` task listing every site as a bullet, not N tasks (mixed old/new signatures mid-file is always broken; the sweep is atomic). Split into sub-tasks (`.1`, `.2`…) only when sites live in independent functions/files.
- Every user story from the spec must map to at least one task
- Include a final "Import to dashboard" reminder: after saving, run the import via the AI Workspace dashboard or API
- Read `cat specs/{feature-slug}/contracts/*` first. For each frozen contract, emit one implementation task PER LAYER the feature needs (BE/FE/AND/iOS), all tagged `[CT:<id>]` and marked `[P]`, plus one `QA` contract-test task tagged `[CT:<id>]`. These share one frozen api/params/response so the layers build SIMULTANEOUSLY — a contract task depends only on its contract being Frozen, never on a sibling layer
- Save to `specs/{feature-slug}/tasks.md`
- **Stamp the metadata header**: after writing, run `em stamp specs/{feature-slug}/tasks.md --model <your-model-id>` to finalize the uniform frontmatter (`spec_version`/`created`/`updated`/`pipeline_version`/`model`). REQUIRED — the validate gate blocks any artifact without a conforming header (AIW-FM-CT-001).

## Record Token Usage

After completing this phase (when running standalone, not via `sdd-feature`), record token usage so the tasks phase cost is captured. Skip this step if tasks were generated inside a full `sdd-feature` run — that skill calls `record_pipeline_tokens` once with all three phases at the end.

Call via the `project-hub` MCP:

```
record_pipeline_tokens({
  slug: "<slug>",
  tasks_tokens: <tokens_used>,
  tasks_time_secs: <elapsed_seconds>,
  time_mins: 0,
  tokens_estimated: true,
  implementer_type: "claude",
  implementer_model: "<model-id>"
})
```

Estimate tokens: ~4 tokens/word for context read + generated text. Tasks phase typically ~30–75k tokens (single-stack ~30k, full-stack ~75k). When unsure, use the midpoint (~45k).

When finished, report: total tasks, parallel tasks, number of phases, and remind the user to import tasks into the dashboard with the `project-hub` MCP tool: `import_tasks({ slug: "{slug}" })` (or the `/sdd-import {slug}` command)

▶ Next: `/sdd-import <slug>`  then `/sdd-implement <slug>`
