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

Compare the plan's proposed structure against the project-wide C4 architecture model:

**2a. Layer boundary check** — does each proposed component sit in the right layer?
- UI / presentation components must not directly access data stores
- Business logic must not live in route handlers or UI components
- External calls must go through a dedicated service/adapter layer

Flag any **layer violation** found in the plan's File Changes section.

**2b. Coupling check** — does this feature increase coupling?
- New dependencies between previously independent modules
- Circular imports introduced by proposed file changes
- A single new file that is imported by 5+ existing modules (God Object risk)

For each coupling concern, record:
```
COUPLING: <module-a> → <module-b>  [reason it's concerning]
```

**2c. Existing architecture fit** — does the plan reuse/extend the right containers/components?
- Cross-check the plan's `## Reuse Table` against the C4 model's container/component ids
- Any plan that adds a NEW container without flagging it in architecture.json is a gap

**2d. Pattern consistency** — do the plan's chosen patterns match what the codebase already uses?
- Read the plan's `## Design Approach / Pattern evaluation` table
- Verify each `APPLY` pattern is consistent with how the same pattern is used elsewhere in the codebase
- Flag `AVOID` violations: if the plan proposes something the evaluation said to avoid

### Step 3 — NFR coverage check

Read the spec's `## Non-Functional Requirements` section (added by `sdd-specify`). For each NFR:

| NFR Category | Check |
|---|---|
| Performance / latency | Plan names the hot path; no unbounded queries |
| Scalability | Plan identifies where load grows; any caching/pagination if needed |
| Security | Auth boundary defined; no secrets in logs; input validated at entry |
| Reliability / availability | Failure modes described; no single point of failure introduced |
| Maintainability | No premature abstraction AND no spaghetti; complexity is documented |
| Data integrity | Transactions/rollback considered for any write path |
| Observability | Key operations emit a log line or metric |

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

**If ≥1 signal found:** generate an ADR at `docs/decisions/ADR-NNN.md`:

```bash
# Determine next ADR number
ls docs/decisions/ADR-*.md 2>/dev/null | sort | tail -1 | grep -oE '[0-9]+' | tail -1
# increment by 1, zero-pad to 3 digits
```

Read `.claude/skills/sdd-sa-review/adr-template.md` for the ADR markdown template and field-by-field guidance.

**If no signals found:** write `SA Review: no ADR warranted — no significant arch decision detected.`

### Step 5 — Produce the SA Review report

Write `specs/{slug}/sa-review.md` — read `.claude/skills/sdd-sa-review/sa-review-template.md` for the full report template with all required sections.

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

```
🏛️  SA REVIEW: {slug}
   Status: PASS | PASS WITH WARNINGS | BLOCKED
   Arch alignment: ✅/⚠️/❌  (violations: N)
   NFR coverage:   COVERED:N  PARTIAL:N  MISSING:N
   Coupling risks: N
   ADR: ADR-NNN created | none warranted
   Blocking issues: N
   Warnings: N
   Report: specs/{slug}/sa-review.md
▶ Next: /sdd-tasks {slug}  (or fix blocking issues first)
```

## RULES

- Run between `sdd-plan` (gate passed) and `sdd-tasks` — never skip for M/L lane
- Never fabricate — if architecture.json is absent, note it and base review on plan.md alone
- ADR numbering is sequential across the whole project (`docs/decisions/`); check the existing list
- Create `docs/decisions/` if it does not exist
- A BLOCKED result halts the pipeline; the user must either fix the plan or explicitly override
- The sa-review.md is a pipeline artifact — it is NOT the ADR. They are separate files.
- Keep the review focused: flag real risks, not theoretical ones. Three real issues beat ten speculative ones.
