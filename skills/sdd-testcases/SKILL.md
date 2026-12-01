---
name: sdd-testcases
description: Generate manual test cases (testcases.json) from a feature spec's acceptance scenarios — ITSM/test-management compatible, exportable to CSV via sdd-export-tests
tags: [sdd, qa, testcases]
---

Generate the `testcases` phase artifact for a feature: a `testcases.json` file derived from the
spec's user stories and acceptance scenarios, plus a `tc-coverage.md` matrix proving every FR is
accounted for.

## Instructions

### Step 0 — Build the coverage target list (mandatory before writing any TC)

Extract every testable item from the spec — this is the checklist you must fully cover:

```bash
# All FR IDs
grep -oE '{PROJ}-[A-Z]+-FR-[0-9]+' specs/{slug}/spec.md | sort -u
# All User Story IDs
grep -oE '### User Story [0-9]+' specs/{slug}/spec.md
# All named Edge Cases
grep -A1 '### Edge Cases' specs/{slug}/spec.md | grep -v '^--$'
```

Write a scratch list:
```
Coverage targets:
  FRs:         FR-001, FR-002 … FR-NNN  (N total)
  User stories: US1 … USN
  Edge cases:   N named
```

**Never skip this step.** Silent FR gaps — where a test looks complete but entire FRs have no
test case — are the primary source of "implemented but untested" production bugs.

### Step 1 — Read inputs

1. Read the spec: `cat specs/{slug}/spec.md` — collect every User Story, Acceptance Scenario
   (Given/When/Then), and Edge Case.
2. Read the structure template: `em template testcases`.

For this phase, pull from any input docs: **edge cases, business rules, validation and error states**.
Use `em doc map docs/input/<ticket>` if not already built, then read only the sections you need.

### Step 2 — Generate test cases

Map every item from the Step 0 list to at least one test case before writing any:

- One test case per acceptance scenario (minimum); add cases for edge cases worth manual verification.
- IDs sequential `TC-001…`; fields:
  - `ID`, `Scenario` (story/flow name), `Testcase description`
  - `Priority` (inherit the story's P1/P2/P3)
  - `Tags`: `@smoke` (happy path), `@critical` (P1 correctness), `@boundary` (BVA), `@e2e` (cross-feature)
  - `Pre-condition` (the Given), `Test steps` (numbered, from the When)
  - `Expected result` (the Then), `Actual result` (empty), `Status` (`"Not Run"`), `Tester` (empty)
  - `Notes`: **required** — list every US# and FR-NNN this TC covers (e.g. `"FR-027, FR-028, BH-134"`)
- Add at least one `@e2e` test case for every feature with ≥2 user stories that interact.

### Step 3 — Write `testcases.json`

Write the JSON array to `specs/{slug}/testcases.json` (valid JSON, no trailing commas).

### Step 4 — Gate

```bash
em validate {slug} testcases   # exit 0 = pass
```

Fix any errors (invalid JSON, missing required fields: `ID`, `Testcase description`, `Test steps`,
`Expected result`) and re-run until exit 0.

### Step 4b — Automated FR coverage check (deterministic, runs on every project)

After the gate passes, mechanically verify every FR from the spec is referenced in at least one TC's
`Notes` field. This check is **not agent judgment** — it is a deterministic cross-reference that cannot
be fooled by well-written prose.

```bash
em check fr-coverage {slug}
```

It prints `OK`, `SKIP` (no `spec.md`, no FRs, or no `testcases.json`) or `MISSING` with one line per FR no TC names; superseded FRs are excluded. Exit 1 on `MISSING`.

- **Exit 1** → pipeline STOPS. Add missing TCs or add FR IDs to existing TC `Notes` fields, then re-run Step 4b until it exits 0.
- **Exit 0** → proceed to Step 5.

### Step 5 — Produce the coverage matrix

Write `specs/{slug}/tc-coverage.md`:

Read `tc-coverage-template.md` for the full `tc-coverage.md` template — fill in every table row and justification section.

**Any ❌ MISSING row must be resolved before advancing.** Either add the missing test case (preferred), or write a justification for which existing TC implicitly covers it.

## Feature

$ARGUMENTS

## Rules

- **Step 0 is mandatory** — enumerate every FR, US, and Edge Case from the spec *before* writing
  any TC. Never start with the acceptance scenarios and assume you'll catch everything.
- Every FR must appear in `tc-coverage.md` with a TC reference or a written justification.
  "Covered implicitly by TC-NNN" is valid only when TC-NNN's `Notes` field actually lists that FR.
- `Tags` field is required on every TC — it drives QA triage (smoke vs full regression).
- Execution fields stay empty/default: `Actual result` empty, `Tester` empty, `Status` = `"Not Run"`.
- Do not invent functionality not in the spec — test cases cover the spec, nothing more.
- Recommend `/sdd-export-tests {slug}` afterwards when the team needs a CSV for ITSM/test tools.

When finished, report: **total TCs, FR coverage (N/N), any unresolved gaps**, path to
`testcases.json` and `tc-coverage.md`, gate result.
