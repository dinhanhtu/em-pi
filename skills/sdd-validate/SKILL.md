---
name: sdd-validate
description: Run the SDD phase-artifact quality gate on specs/<slug>/<artifact>. Returns OK or errors/warnings. Use between pipeline phases before advancing.
tags: [sdd, validation, gate]
---

# SDD Validate — Artifact Quality Gate

`$ARGUMENTS` = `<slug> <phase>`, phase ∈ `spec` | `plan` | `testcases` | `tasks`.

```bash
em validate <slug> <phase>
```

Prints `WARNING: …` lines (stdout), `ERROR: …` lines (stderr), and a final verdict line:

```
Gate: OK (<slug> <phase>)                      exit 0
Gate: OK with N warning(s) (<slug> <phase>)    exit 0
Gate: BLOCKED (<slug> <phase>): N error(s), M warning(s)    exit 1
```

It is the same validator the War Room and `sdd-feature` use; it reads `specs/<slug>/{spec,plan,testcases,tasks}`
and rejects empty or stub artifacts.

| Result | Action |
|--------|--------|
| OK | Proceed to the next phase |
| OK with warnings | Surface every warning, then proceed |
| BLOCKED | Report every error and STOP — fix the artifact, re-run; never advance past a blocked gate |

An unknown phase or a missing `specs/<slug>/<artifact>` is an error (exit 1). If `em` is unavailable, the
`validate_artifact({ slug, phase })` MCP tool runs the same check.
