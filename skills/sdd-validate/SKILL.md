---
name: sdd-validate
description: Run the SDD phase-artifact quality gate on specs/<slug>/<artifact>. Returns OK or errors/warnings. Use between pipeline phases before advancing.
tags: [sdd, validation, gate]
---

# SDD Validate — Artifact Quality Gate

Run the shared SDD phase validator on a feature's artifact.

## Arguments

`$ARGUMENTS` — space-separated: `<slug> <phase>`

Examples:
- `/sdd-validate testcase-execution spec`
- `/sdd-validate my-feature tasks`

Phase must be one of: `spec`, `plan`, `testcases`, `tasks`

## Instructions

1. Parse `$ARGUMENTS` into `slug` and `phase`.
2. Call `validate_artifact({ slug: "<slug>", phase: "<phase>" })` (project-hub MCP).
3. Report the result:
   - **OK** — gate passes, proceed to the next phase.
   - **OK with warnings** — surface warnings, continue.
   - **Errors (blocked)** — report every error; do NOT advance past this gate.

Fallback if MCP unavailable: `aiw validate <slug> <phase>`

## Gate semantics

| Result | Action |
|--------|--------|
| OK | Proceed |
| Warnings | Surface and continue |
| Errors / blocked | STOP — fix artifact first, then re-run |
