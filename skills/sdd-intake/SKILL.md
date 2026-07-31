---
name: sdd-intake
description: Phase 0 readiness gate — assess whether input documents have enough detail for the SDD pipeline, produce a Clarity Report if not
---

# SDD Intake — Requirements Readiness Gate

Assess whether raw input documents contain enough actionable detail to enter the SDD pipeline. Either greenlights or blocks with a Clarity Report.

## Input

`$ARGUMENTS` — path to a file/directory, or empty (scans `docs/input/`).

## WORKFLOW

### Step 1 — Discover & Read Documents

```bash
find docs/input -type f \( -name "*.md" -o -name "*.pdf" -o -name "*.docx" -o -name "*.png" \) | sort
```

For PDF/DOCX/PPTX: convert with `em convert <file>` first, then read the markdown output.
For PNG/JPG: read the image multimodally.

### Step 2 — Score Readiness Dimensions

| # | Dimension | ✅ Present | ⚠️ Partial | ❌ Missing |
|---|---|---|---|---|
| 1 | **Actors & Roles** | Named users with distinct responsibilities | Roles vague | None identified |
| 2 | **Discrete Features** | Bounded, countable capabilities | Implied but not enumerated | Just high-level vision |
| 3 | **Acceptance Criteria** | Testable conditions (Given/When/Then) | Some features have criteria | No testable conditions |
| 4 | **Data Model** | Key entities, relationships, cardinality | Entities named, relations unclear | No data structure info |
| 5 | **Integrations** | External systems named with direction | Named but no detail | None (or N/A for standalone) |
| 6 | **Scope Boundary** | Explicit in-scope AND out-of-scope | In-scope implied | Unbounded / "everything" |
| 7 | **Tech Constraints** | Stack, deployment, NFRs stated | Some tech mentioned | No technical context |

**Scoring:** ✅ = 2pts, ⚠️ = 1pt, ❌ = 0pt. Dimensions 1–3 are critical — any ❌ = NOT READY regardless of total. Total ≥ 10/14 AND no critical ❌ = READY.

### Step 3 — Output

**READY:** Report scores and proceed. Write `docs/input/.intake-passed.json` with file hashes.

**NOT READY:** Write `docs/input/clarity-report.md` listing every gap as a question the user must answer before re-running intake. Block the pipeline.

## Rules

- Do not infer or fill gaps — surface them as questions
- Every ❌ in dimensions 1–3 must be a named, written question in the clarity report
- After passing, save SHA-256 hashes of all input files to `.intake-passed.json`

▶ On READY: `/skill:sdd-clarify <slug>`
