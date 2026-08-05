---
name: sdd-tasks
description: Decompose plan into granular task checklist with dependencies
---

Break an implementation plan into a granular task checklist.

## Instructions

1. Read `specs/{slug}/plan.md`
2. Read `specs/{slug}/spec.md`
3. Run `em template tasks` to read the tasks template format
4. Search for current codebase patterns for accurate task scoping

## Feature to decompose

$ARGUMENTS

## What to produce

Write `specs/{slug}/tasks.md` with:

- Tasks grouped by phase: Setup → one phase per User Story → Polish
- Globally-unique task IDs: `{PROJ}-{FEAT}-{LAYER}-{NNN}` (LAYER ∈ BE/FE/AND/IOS/INFRA/DATA/QA/DOC)
- `[P]` marks tasks that can run in parallel
- `[US#]` tags link tasks to user stories
- `[CT:<id>]` tags link tasks to interface contracts
- Estimates on every task: `(~Nm, ~Nk tok, human ~Nh)`
- Phase summary: `**Phase estimate**: ~N tasks, ~Nm AI time, ~Nk tokens, human ~Nh`
- Dependencies section at the bottom

## Reuse Table (required)

Carry the Reuse Table from `plan.md`. Classify each element as REUSE/EXTEND/NEW. NEW rows require a justification.

## Rules

- Each task completable in under 30 minutes; split if bigger
- Mark parallel opportunities aggressively — independent file changes can always run in parallel
- Every stub in `plan.md`'s UI Stubs section needs a BE task + FE task + QA task
- After writing, stamp: `em stamp specs/{slug}/tasks.md --model <model-id>`
- Gate: `em validate <slug> tasks`

▶ Next: `/skill:sdd-implement <slug>`
