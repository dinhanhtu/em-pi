---
name: sdd-plan
description: Create technical implementation plan with architecture and file structure
tags: [sdd, planning, architecture]
---

Create a technical implementation plan from an existing feature spec.

## Instructions

1. Use `search_project` to find related code, existing patterns, and architecture context
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`, and `jq .engineering_principles .em-sdd/rules.json` — the Design approach MUST cite the principle ids it relies on, every `Deviation:`, the pattern evaluation, a service-boundary record when a boundary changes, and a migration plan when a schema changes (`engineering_principles.pipeline_application.sdd_plan`)
3. Run `em template plan` (shell — mcp_run cannot run em) to read the plan template
4. Use `mcp_run` to read the feature spec: `cat specs/{feature-slug}/spec.md`
5. Use `mcp_run` to inspect relevant source files referenced in the spec

## Feature to plan

$ARGUMENTS

If this is a feature slug (e.g., `add-mobile-payments`), read the spec from `specs/{slug}/spec.md`.
If this is a description, find the matching spec first.

### Reading the input document

Input requirements from prior phases may reference large source documents. Read strategically:

1. Run `em doc map docs/input/<ticket>` to build or refresh `_map.md` (deterministic, no cost)
2. Read `_map.md` — it lists every section with its exact line range
3. Read only the sections this phase needs with `head -n <end> <file> | tail -n +<start>`
4. Cite sources in the plan as `file:start-end` so reviewers can verify details against the exact lines

For this phase, pull: **data fields, column specifications, formula specifications, confirmed definitions**.

## Phase 0: Research (before designing)

Before writing the plan, research better solutions:

1. **Search web for alternatives**: Use `WebFetch` or web search to look up:
   - Existing libraries/packages that solve this problem (avoid reinventing)
   - Architectural patterns used by similar projects
   - Best practices and common pitfalls for this type of feature
   - Performance benchmarks if relevant

2. **Check library docs**: If a library is being considered, fetch its current docs to verify:
   - API compatibility with our Node.js/ESM stack
   - Bundle size / dependency footprint
   - Maintenance status (last commit, open issues)
   - Use `context7` MCP if available for library documentation

3. **Compare approaches**: Document at least 2 viable approaches with trade-offs:
   - Option A: [simplest/most standard]
   - Option B: [most capable/scalable]
   - Recommendation with reasoning

4. **Save research**: Write findings to `specs/{feature-slug}/research.md` including:
   - Links to references consulted
   - Libraries evaluated (with versions)
   - Approach comparison table
   - Chosen approach and why

## What to produce

A `plan.md` following the template structure:
- **Summary**: What we're building and the technical approach (informed by research)
- **Constitution Check**: Checklist verifying alignment with all principles
- **Project Structure**: Directory layout for this feature's docs and source impact
- **File Changes**: Every file that will be created or modified, with what changes
- **Complexity Tracking**: Any non-obvious decisions and why simpler alternatives were rejected
- **Dependencies**: External packages (with versions from research), internal modules, ordering constraints
- **Side-artifact markers** (required) — the plan MUST declare, with one explicit marker line each, whether the conditional side-artifacts apply, so the gate never nags for files a change genuinely doesn't need:
  - `Data model: none (no schema change)` **or** `Data model: see data-model.md` — write `data-model.md` **only** when the change introduces or alters a data schema.
  - `Contracts: none (no new/changed interface)` **or** `Contracts: see contracts/` — write `contracts/` **only** when the change introduces or alters an interface (REST/GraphQL/RPC/event/CLI/MCP/UI prop-contract).
- **Contracts** (`contracts/{PROJ}-{FEAT}-CT-NNN.md`, from contract-template.md) — one shared interface definition per cross-layer boundary (type, endpoint, params, request/response, errors, load) so BE/FE/mobile implement the same api/params/response in parallel
- **C4 architecture** (`architecture.html`, from architecture-template.html) — self-contained Context/Container/Component diagram (constitution X)
- **Design approach** — fit-for-purpose rationale, explicit pattern evaluation (see below), and the success/error status codes each contract returns (constitution VIII–IX)

  **Pattern evaluation (required in every plan):** For this feature, evaluate which design patterns are *candidates* and make a deliberate call for each:

  | Pattern / Anti-pattern | Decision | Reason |
  |------------------------|----------|--------|
  | e.g. Repository pattern | APPLY | isolates DB from service layer |
  | e.g. God Object | AVOID | several existing services risk becoming one — keep split |
  | e.g. Factory | SKIP | only one concrete type; abstraction buys nothing here |

  - **Decision values**: `APPLY` (use it), `SKIP` (considered, not needed), `AVOID` (explicit anti-pattern guard for this feature).
  - Name the pattern only when the call is non-obvious — skip well-known patterns that obviously don't apply.
  - Anti-patterns worth flagging: God Object, Anemic Domain Model, Premature Generalization, Magic Numbers, Service Locator, Spaghetti Event Handling. Add feature-specific ones as they come up in research.
  - If no patterns are relevant, write: `Pattern evaluation: none — direct solution, no structural pattern needed.`
  - The goal is a deliberate choice, not pattern-collection. Three rows that matter beat ten that don't.

## UI Stub Audit (run when prototype/HTML/design-reference exists)

Read `ui-stub-audit.md` for the full stub-detection procedure, example table, and business-rule extraction guidance.

## Reuse Table (required in every plan)

Read `reuse-table.md` for the full reuse-table format, `em inventory` invocation, and validation gate rules.

## Rules

- **Research before designing** — never pick an approach without checking if a better/standard one exists
- The constitution check is a GATE — if any principle is violated, stop and flag it
- Every file change must specify whether it's CREATE or MODIFY
- No premature abstractions — favor direct solutions
- Reference specific line numbers and functions from existing code when describing modifications
- Save to `specs/{feature-slug}/plan.md`
- **Stamp the metadata header**: after writing, run `em stamp specs/{feature-slug}/plan.md --model <your-model-id>` to finalize the uniform frontmatter (`spec_version`/`created`/`updated`/`pipeline_version`/`model`). REQUIRED — the validate gate blocks any artifact without a conforming header (EM-FM-CT-001).
- **Declare the side-artifact markers explicitly** — every plan carries one `Data model:` and one `Contracts:` marker line (`none (…)` or `see …`). Emit `data-model.md`/`contracts/` ONLY when the marker says `see …`; never write an empty boilerplate file just to satisfy the gate. The gate (`em validate <slug> plan`) reads these markers and only warns when a marker says `see …` but the file is absent (see `.em-sdd/specify/memory/triage-rules.md`)
- For every cross-layer interface, read `em template contract` and write one `specs/{feature-slug}/contracts/{PROJ}-{FEAT}-CT-NNN.md`; freeze its api/params/response and map it to the FR(s) it serves so all layers can build against it simultaneously
- Write `specs/{feature-slug}/architecture.html` from `em template architecture`, filling the three C4 levels (Context/Container/Component); name any design patterns applied (don't force them) and document each contract's status codes in the plan's Design Approach section
- If web search is unavailable or times out, proceed with internal context only — note "research limited" in research.md

## Record Token Usage

After completing this phase (when running standalone, not via `sdd-feature`), record token usage so the plan phase cost is captured. Skip this step if the plan was authored inside a full `sdd-feature` run — that skill calls `record_pipeline_tokens` once with all three phases at the end.

Call via the `project-hub` MCP:

```
record_pipeline_tokens({
  slug: "<slug>",
  plan_tokens: <tokens_used>,
  plan_time_secs: <elapsed_seconds>,
  time_mins: 0,
  tokens_estimated: true,
  implementer_type: "claude",
  implementer_model: "<model-id>"
})
```

Estimate tokens: ~4 tokens/word for context read + generated text. Plan phase typically ~25–80k tokens. When unsure, use the midpoint (~50k).

When finished, report: number of files affected, research sources consulted, any constitution concerns, and the file path.

▶ Next: `/sdd-sa-review <slug>`  (M/L features — arch gate before tasks)
▶ Next: `/sdd-tasks <slug>`  (S features — skip SA review, go straight to tasks)
