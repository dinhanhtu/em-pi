---
name: sdd-testcases
description: Generate manual test cases (testcases.json) from a feature spec's acceptance scenarios — ITSM/test-management compatible, exportable to CSV via sdd-export-tests
---

Generate the `testcases` phase artifact for a feature: a `testcases.json` file derived from the
spec's user stories and acceptance scenarios.

## Instructions

1. Read the spec: `cat specs/{slug}/spec.md` — collect every User Story, Acceptance Scenario
   (Given/When/Then), and Edge Case.
2. Read the structure template: `em template testcases`.
3. **Generate test cases**:
   - One test case per acceptance scenario (minimum); add cases for edge cases worth manual verification.
   - IDs sequential `TC-001…`; map fields: `ID`, `Scenario` (story/flow name), `Testcase description`,
     `Priority` (inherit the story's P1/P2/P3), `Pre-condition` (the Given), `Test steps` (numbered,
     from the When), `Expected result` (the Then), `Actual result` (empty), `Status` (`"Not Run"`),
     `Tester` (empty), `Notes` (traceability: the US# and FR ids it covers).
4. **Write** the JSON array to `specs/{slug}/testcases.json` (valid JSON, no trailing commas).
5. **Gate**: run `em validate {slug} testcases` — fix any errors (invalid JSON, missing required
   fields: ID, Testcase description, Test steps, Expected result) and re-run until exit 0.

## Feature

$ARGUMENTS

## Rules

- Every test case must be traceable to a specific user story or functional requirement (put the ids in `Notes`).
- Execution fields stay empty/default (`Actual result`, `Tester` empty; `Status` = `"Not Run"`).
- Do not invent functionality not present in the spec — test cases cover the spec, nothing more.
- Recommend `/sdd-export-tests {slug}` afterwards when the team needs a CSV for ITSM/test tools.

When finished, report: number of test cases, path to `testcases.json`, and gate result.
