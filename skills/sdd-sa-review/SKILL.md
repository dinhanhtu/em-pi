---
name: sdd-sa-review
description: Solution Architect review gate — runs after sdd-plan, checks arch alignment, coupling risks, NFR coverage, and generates an ADR when a significant arch decision is detected. Blocks tasks phase if critical issues are unresolved.
tags: [sdd, architecture, review, nfr, adr, gate]
---

# SDD SA Review — Architecture Quality Gate

Perform a Solution Architect review of a feature's plan before tasks are authored. This gate runs
**between `sdd-plan` and `sdd-tasks`** (Step 2.5 in `sdd-feature`). It cannot be skipped for M/L
lane features.

## Arguments

`$ARGUMENTS` — feature slug (e.g. `068-add-mobile-payments`)

## WORKFLOW

### Step 1 — Load inputs

```bash
cat specs/{slug}/spec.md
cat specs/{slug}/plan.md
cat specs/constitution.md
cat docs/architecture.json 2>/dev/null || cat docs/architecture.html 2>/dev/null
ls specs/{slug}/contracts/ 2>/dev/null
```

Also run `search_project` with the feature topic to surface related components and prior decisions.

### Step 2 — Architecture alignment check

Compare the plan against the C4 architecture model. Read `references/review-details.md` §1 for the full sub-checks: 2a layer boundary (UI/BL/data layer violations), 2b coupling (new deps, circular imports, God Object) with COUPLING: format, 2c architecture fit (Reuse Table vs C4 container ids), 2d pattern consistency (APPLY/AVOID from Design Approach table).

### Step 3 — NFR coverage check

Read the spec's `## Non-Functional Requirements` section (added by `sdd-specify`). For each NFR:

see `references/gates.md` §1 (NFR category checklist with per-category checks)

Rate each as: **COVERED** / **PARTIAL** (plan mentions it but vaguely) / **MISSING** (not addressed).

Any NFR rated **MISSING** for a feature that explicitly requires it (stated in spec) is a **blocking issue**.

### Step 4 — ADR decision (auto-detect)

Scan the plan for any of these signals that indicate a **significant architectural decision**:

- A new external dependency added (library, service, API)
- A new data store or schema introduced
- A new cross-layer contract introduced
- A deviation from an existing pattern in the codebase
- A decision that the plan's Complexity Tracking notes as "non-obvious"
- Anything that future maintainers would ask "why did we do it this way?"

**If ≥1 signal found:** generate an ADR at `docs/decisions/ADR-NNN.md`. Read `references/review-details.md` §2 for the ADR number bash command and field guidance.

**If no signals found:** write `SA Review: no ADR warranted — no significant arch decision detected.`

### Step 5 — Produce the SA Review report

Write `specs/{slug}/sa-review.md` — read `sa-review-template.md` for the full report template with all required sections.

### Step 6 — Gate decision

| Outcome | Condition | Action |
|---------|-----------|--------|
| **PASS** | 0 blocking issues | Continue to `sdd-tasks` automatically |
| **PASS WITH WARNINGS** | 0 blocking, ≥1 warnings | Surface warnings, continue automatically |
| **BLOCKED** | ≥1 blocking issue | STOP. Report issues. Do NOT proceed to tasks. |

**Blocking conditions:**
- Any NFR rated MISSING that the spec explicitly requires
- A layer boundary violation that crosses a constitution principle
- A proposed new external dependency with no justification in research.md
- A God Object risk (single new file imported by 5+ modules) with no mitigation in the plan

**Warning conditions (non-blocking):**
- NFR PARTIAL (mentioned but vaguely)
- Coupling concern without clear mitigation
- Plan's architecture.json not updated for a new container

### Step 7 — Report

see `references/gates.md` §2 (full SA review report format template)

## RULES

- Run between `sdd-plan` (gate passed) and `sdd-tasks` — never skip for M/L lane
- Never fabricate — if architecture.json is absent, note it and base review on plan.md alone
- ADR numbering is sequential across the whole project (`docs/decisions/`); check the existing list
- Create `docs/decisions/` if it does not exist
- A BLOCKED result halts the pipeline; the user must either fix the plan or explicitly override
- The sa-review.md is a pipeline artifact — it is NOT the ADR. They are separate files.
- Keep the review focused: flag real risks, not theoretical ones. Three real issues beat ten speculative ones.
