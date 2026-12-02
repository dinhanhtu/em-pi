---
name: sdd-testcases
description: Generate manual test cases (testcases.json) from a feature spec's acceptance scenarios — ITSM/test-management compatible, exportable to CSV via sdd-export-tests
tags: [sdd, qa, testcases]
---

Generate the `testcases` phase artifact for a feature: a `testcases.json` file derived from the
spec's user stories and acceptance scenarios, plus a `tc-coverage.md` matrix proving every FR,
user story and edge case is accounted for.

**Split of work.** You decide what to test and write the scenarios. `em testcases` does the
mechanical part: the coverage target list, test-case IDs, execution-field defaults, `Notes`
formatting, the gate and the coverage matrix. Never hand-write `testcases.json` IDs or
`tc-coverage.md`.

## Instructions

### Step 0 — List the coverage targets (mandatory before writing any TC)

```bash
em testcases targets {slug}
```

Prints every active FR (superseded ones are excluded), every user story with its priority and
scenario count, and every edge case numbered `EC1…ECn` (the bullets under the spec's Edge Cases
heading). This is the checklist you must fully cover.

**Never skip this step.** Silent gaps — where a test set looks complete but entire FRs have no
test case — are the primary source of "implemented but untested" production bugs.

### Step 1 — Read inputs

1. Read the spec: `specs/{slug}/spec.md` — every User Story, Acceptance Scenario
   (Given/When/Then) and Edge Case.
2. `em template testcases` shows the shape of a stored test case.

For this phase, pull from any input docs: **edge cases, business rules, validation and error states**.
Use `em doc map docs/input/<ticket>` if not already built, then read only the sections you need.

### Step 2 — Design the test cases

Map every target from Step 0 to at least one test case before writing any:

- One test case per acceptance scenario (minimum); add cases for edge cases worth manual verification.
- Per case you supply:
  - `scenario` (story/flow name), `description`
  - `priority` — inherit the story's P1/P2/P3
  - `tags` — `@smoke` (happy path), `@critical` (P1 correctness), `@boundary` (BVA), `@e2e` (cross-feature); at least one
  - `precondition` (the Given), `steps` (an array; the When, numbered for you), `expected` (the Then)
  - `covers` — **required**: every target the case verifies, as `FR-027` (or the full id), `US2`, `EC3`. This is written to `Notes`, which is what the gate reads.
- Add at least one `@e2e` test case for every feature with ≥2 user stories that interact.

### Step 3 — Write them

Put the cases in a JSON array (`cases.json`) and:

```bash
em testcases add {slug} cases.json           # dry run: shows ids and covers, writes nothing
em testcases add {slug} cases.json --apply
```

It appends to `specs/{slug}/testcases.json` (created if absent), continues the existing ID scheme
(`TC-001…`, or e.g. `AIW-X-TC-008`), and fills `Actual result` empty, `Status` `"Not Run"`,
`Tester` empty. A case already present (same scenario and description) is skipped, so re-running
is safe. The whole batch is rejected if any entry is invalid: a bad priority or tag, empty
fields, or a `covers` entry that is not an active FR, an existing user story or an existing edge case.

### Step 4 — Gate

```bash
em testcases check {slug}      # exit 0 = pass, 1 = errors
```

It runs the phase-artifact gate (valid JSON, required fields) and then checks, per test case:
unique ID, priority, `Tags` present and known, `Notes` present with every cited FR/US/EC existing
in the spec. Finally, every active FR, every user story and every edge case must be named in at
least one test case's `Notes`. It warns when the spec has ≥2 user stories and no `@e2e` case.

- **Exit 1** → pipeline STOPS. Add the missing cases (or add the target to the `covers` of the case that really verifies it), re-run `add`, then `check` until it exits 0.
- **Exit 0** → proceed to Step 5.

This is a deterministic cross-reference of ids, so it cannot be fooled by well-written prose.

### Step 5 — Coverage matrix

```bash
em testcases coverage {slug} --apply         # writes specs/{slug}/tc-coverage.md
```

Renders the FR, user-story and edge-case tables with the test cases covering each, and a summary.
Exit 1 if any row is `❌ MISSING`; it cannot be advanced past while one remains. There is no
justification section: a target that a case covers only implicitly belongs in that case's `covers`,
and then it is covered.

## Feature

$ARGUMENTS

## Rules

- **Step 0 is mandatory** — list every FR, user story and edge case *before* writing any case. Never start with the acceptance scenarios and assume you'll catch everything.
- `Tags` and `Notes` are required on every case — tags drive QA triage (smoke vs full regression), `Notes` drives coverage.
- Do not invent functionality not in the spec — test cases cover the spec, nothing more.
- Never edit execution fields (`Actual result`, `Tester`, `Status`) when generating.
- Recommend `/sdd-export-tests {slug}` afterwards when the team needs a CSV for ITSM/test tools.

When finished, report: **total TCs, coverage (FRs N/N, stories N/N, edge cases N/N), any unresolved gaps**, the paths to
`testcases.json` and `tc-coverage.md`, and the `em testcases check` result.
