---
name: sdd-plan
description: Create technical implementation plan with architecture and file structure
tags: [sdd, planning, architecture]
---

Create a technical implementation plan from an existing feature spec.

## Instructions

1. Use `search_project` to find related code, existing patterns, and architecture context
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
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

Before listing file changes, scan every UI component in the prototype or design-reference for
**stubbed or placeholder content** — hardcoded strings like "No X data", empty states, static mock
rows, or components that render without fetching real data.

Common stub signals to search for:
- Static text: `"No X data"`, `"Coming soon"`, `"—"`, `"N/A"`, `"0"` hardcoded in JSX/HTML
- Hardcoded fallback values: `const assignedHours = 8` (ignoring real data)
- Empty component bodies: a tab/panel that just renders a placeholder `<div>`
- Mock data imported at the top of a component file
- `// TODO: fetch real data` comments
- A UI section visible in the prototype that has no corresponding API call in the codebase

For each stub found, record in `plan.md` under a `## UI Stubs` section:

| Component | Stub signal | Backend extension needed | FE wiring needed |
|-----------|-------------|--------------------------|------------------|
| DetailTab | renders "No data" unconditionally | add `detail` field to GET `/api/resource/:id` | replace hardcoded text with `data.detail` |
| SummaryGrid | hardcoded `total = 0` | no (already returned by existing endpoint) | read `response.total` instead |
| StatsPanel | `const capacity = 8` default, ignores DB | none (add query in existing endpoint) | consume `cell.capacityHours` from hook |

- **Stub signal**: the exact text or pattern that reveals the stub (quoted string, constant, empty body).
- **Backend extension**: the specific endpoint/query to add or extend. Write "none" only when the endpoint already returns the needed data.
- **FE wiring**: the component + hook change needed to consume real data instead of the stub.

Each stub row becomes a mandatory pair of tasks in `sdd-tasks` (BE + FE). A plan that touches a UI
component with a known stub but omits the data-wiring tasks is **incomplete** — the validate gate
will warn and reviewers should block it.

Also scan prototype data and constants for **business rules** embedded in sample data or JS variables:
- Hard limits (e.g., max hours/day, max percentage, minimum threshold)
- Default/fallback values used when no real record exists
- Derived calculations (e.g., percentage from ratio, bar width from hours)

Record each business rule with its source (file:line or variable name) in the plan's **Complexity
Tracking** section so implementers enforce them consistently in code, not by guessing from visuals.

## Reuse Table (required in every plan)

Before listing file changes, run `em inventory` to generate `.em-sdd/inventory/inventory.json`.
Then include a `## Reuse Table` section in `plan.md` that classifies every UI element (from
wireframe/figma/html) and every function/service in the plan:

| Element | Decision | Target (inventory id) | Justification (required for NEW) |
|---------|----------|------------------------|-----------------------------------|
| ExampleComponent | REUSE | ExampleComponent@src/ui/Example.tsx | — |
| helperFn | EXTEND | helperFn@src/lib/helpers.ts | adding a second param |
| NewWidget | NEW | — | no existing widget covers this data shape |

- `REUSE <id>` — use the existing entry as-is; `id` is `name@source_file` from inventory.json.
- `EXTEND <id>` — build on an existing entry; describe the extension in Justification.
- `NEW — <justification>` — only when nothing in the inventory fits; **justification is required**.
- For features with nothing reusable, write one line: `Reuse Table: none (no reusable elements)`

**The `em validate <slug> plan` gate blocks if:** the table is missing (no `none` marker either),
or any `NEW` row has an empty justification. Run the gate after writing plan.md; fix before advancing.

For figma/wireframe → plan: map **each wireframe region** to an inventory component (or justified NEW).

## Rules

- **Research before designing** — never pick an approach without checking if a better/standard one exists
- The constitution check is a GATE — if any principle is violated, stop and flag it
- Every file change must specify whether it's CREATE or MODIFY
- No premature abstractions — favor direct solutions
- Reference specific line numbers and functions from existing code when describing modifications
- Save to `specs/{feature-slug}/plan.md`
- **Stamp the metadata header**: after writing, run `em stamp specs/{feature-slug}/plan.md --model <your-model-id>` to finalize the uniform frontmatter (`spec_version`/`created`/`updated`/`pipeline_version`/`model`). REQUIRED — the validate gate blocks any artifact without a conforming header (AIW-FM-CT-001).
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
