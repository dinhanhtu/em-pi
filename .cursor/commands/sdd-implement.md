---
name: sdd-implement
description: Execute SDD tasks with auto-tracking and token counting
---

Implement tasks from the SDD task board.

> **Critical rules:**
> 1. **Skip done tasks** — never re-implement a task already marked `done`.
> 2. **Commit after every task** — one atomic commit per task, no batching.
> 3. **Lint and security gates are mandatory** — do not mark a task done until both pass.

**Commit authorization:** Invoking this skill is explicit user authorization to auto-commit after each task.

## Instructions

1. Read `specs/{slug}/spec.md` and `specs/{slug}/plan.md` for context
2. Read `specs/constitution.md` and `.ai-workspace/rules.json` for constraints
3. List tasks from `specs/{slug}/tasks.md` — skip any already done
4. For large files (>500 lines), search for specific sections instead of reading the whole file

## What to implement

$ARGUMENTS

If a feature slug: implement the next `todo` tasks in dependency order.
If a task ID (e.g. `AIW-MPS-BE-003`): implement just that task.
If empty: find the first feature with remaining `todo` tasks.

## Pre-flight: Requirements Gate

Before the first task, scan `specs/{slug}/spec.md` for `[NEEDS CLARIFICATION]` markers. If any exist → **BLOCKED**. Ask the user to confirm or correct each observation before proceeding.

## Per-task loop

For each task in dependency order:

1. Read the task description from `tasks.md`
2. Find the relevant source files (`em where <symbol>` or grep)
3. Implement the change
4. Run lint: `/skill:ws-lint`
5. Run security check: `/skill:ws-security`
6. Run tests: `em test` or the project's test command
7. If all pass → commit with message `feat(<slug>): <task-id> <task-title>`
8. Mark the task done
9. Retain key decisions in project memory (mnemopi, if available):
   `retain("<task-id>: <what was decided and why, one sentence>", { importance: 0.7 })`

## Per-task commit format

```
feat(<slug>): <TASK-ID> <task title>

- <what changed>
- <why this approach>
```

## Rules

- Never batch multiple tasks into one commit
- Never skip lint/security gates — fix before marking done
- If a task is blocked by a dependency, skip it and come back
- After all tasks: run `/skill:ws-review` for a final diff review

▶ Next: `/skill:ws-review`
