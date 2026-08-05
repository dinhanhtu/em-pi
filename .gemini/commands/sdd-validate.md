---
name: sdd-validate
description: Run the SDD phase-artifact quality gate on specs/<slug>/<artifact>. Returns OK or errors/warnings. Use between pipeline phases before advancing.
---

# SDD Validate — Artifact Quality Gate

Run the shared SDD phase validator on a feature's artifact.

## Arguments

`$ARGUMENTS` — space-separated: `<slug> <phase>`

Examples:
- `/skill:sdd-validate my-feature spec`
- `/skill:sdd-validate my-feature tasks`

Phase must be one of: `spec`, `plan`, `testcases`, `tasks`

## Instructions

Run:

```bash
em validate <slug> <phase>
```

Report the result:

| Exit | Meaning | Action |
|------|---------|--------|
| 0 (no warnings) | Passed | Proceed to next phase |
| 0 (with warnings) | Passed with notes | Surface warnings, continue |
| 1 | Blocked | STOP — fix artifact first, then re-run |

## Rules

- Never advance past an exit-1 result
- Fix the specific errors reported before re-running
- Warnings are advisory — surface them but do not block
