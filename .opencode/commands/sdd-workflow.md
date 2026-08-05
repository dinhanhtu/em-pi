---
name: sdd-workflow
description: Full SDD pipeline from idea to implementation — intake, clarify, specify, plan, tasks, implement, review. Use for any new feature or fix.
---

# SDD Workflow — Idea to Implementation

Run the complete SDD pipeline for any new feature, fix, or idea.

## Input

`$ARGUMENTS` — feature description, slug, or path to requirement docs.

## Pipeline

```
/skill:sdd-intake <slug>     → readiness gate
/skill:sdd-clarify <slug>    → resolve all ambiguities
/skill:sdd-feature <slug>    → specify → plan → tasks (gated)
/skill:sdd-implement <slug>  → code each task, commit per task
/skill:sdd-review            → final diff review
```

## When to use each skill standalone

| Situation | Skill |
|---|---|
| Requirements not yet written | `/skill:sdd-intake` |
| Have requirements, need to resolve ambiguities | `/skill:sdd-clarify` |
| Ready for spec + plan + tasks | `/skill:sdd-feature` |
| Tasks written, ready to code | `/skill:sdd-implement` |
| Debugging a bug | `/skill:sdd-fix` |
| Review diff against spec | `/skill:sdd-review` |

## Rules

- Always run intake → clarify → feature before implementing
- Never skip the clarify gate — unresolved ambiguities become bugs
- Invoke skills in order; each gate must pass before the next phase

▶ Start: `/skill:sdd-intake <slug>` or `/skill:sdd-feature <slug>` if requirements are already clear
