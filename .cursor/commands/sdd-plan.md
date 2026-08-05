---
name: sdd-plan
description: Create technical implementation plan with architecture and file structure
---

Create a technical implementation plan from an existing feature spec.

## Instructions

1. Search for related code, existing patterns, and architecture context
2. Read `specs/constitution.md` for principles and constraints
3. Run `em template plan` to read the plan template
4. Read `specs/{slug}/spec.md`
5. Inspect relevant source files referenced in the spec

## Feature to plan

$ARGUMENTS

If a feature slug (e.g. `add-mobile-payments`), read the spec from `specs/{slug}/spec.md`.

## Phase 0: Research

Before designing, research better solutions:
1. Search for existing libraries/packages that solve this problem
2. Compare at least 2 viable approaches with trade-offs
3. Write findings to `specs/{slug}/research.md` — references, libraries evaluated, chosen approach

## What to produce

Write `specs/{slug}/plan.md` with:

- **Summary** — what we're building and the technical approach
- **Constitution Check** — checklist verifying alignment with all principles
- **Reuse Table** — classify each UI element and function as REUSE/EXTEND/NEW with justification
- **File Changes** — every file to create or modify
- **Pattern Evaluation** — deliberate APPLY/SKIP/AVOID for each candidate design pattern
- **Dependencies** — external packages, internal modules, ordering constraints
- **Side-artifact markers** (required):
  - `Data model: none (no schema change)` **or** `Data model: see data-model.md`
  - `Contracts: none (no new/changed interface)` **or** `Contracts: see contracts/`

Write `specs/{slug}/contracts/{PROJ}-{FEAT}-CT-NNN.md` for each cross-layer interface.

## Rules

- Research before designing — check if a better/standard approach exists first
- Constitution check is a gate — flag any violation and stop
- After writing, stamp metadata: `em stamp specs/{slug}/plan.md --model <model-id>`
- Declare side-artifact markers explicitly — only emit `data-model.md`/`contracts/` when the marker says `see …`

▶ Next: `/skill:sdd-tasks <slug>`
