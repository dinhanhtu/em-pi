# Step 1.5 — RED: Write the Failing Test

**Applies when task carries `[TC:<id>]` or `[BH:<id>]`** (from `sdd-tasks` TC & Behavior Coverage).
Skip entirely for INFRA/DOC/config-only tasks — go straight to Step 2.

## Procedure

1. **Resolve the tag to its source:**
   - `[TC:TC-007]` → matching entry in `testcases.json` (`Pre-condition` / `Test steps` / `Expected result`)
   - `[BH:UI-042]` → matching entry in `specs/behaviors/views/current.jsonl` or the feature's `behaviors-snapshot.jsonl` (`given` / `when` / `then`)

2. **Write (or extend) the automated test** using the project's existing test framework and file conventions (find via `search_project`). Assert exactly the Given/When/Then stated in the TC/behavior — do not write assertions the TC/behavior doesn't state; do not skip assertions it does state.

3. **Run just that test.** It must **fail** — and fail because the assertion doesn't hold yet (missing function, wrong return value, unimplemented branch), not because of a syntax/import error or test-runner misconfiguration. A red-for-the-wrong-reason test proves nothing; fix the test itself until the only remaining failure is the missing behavior.

4. **Note** `"RED confirmed: <test name>"` for the commit message. Step 2's job is to make this specific test pass.

## Why this matters

Code written before its test asserts whatever the code happens to do — a circular check that cannot catch a wrong implementation; writing the test from an independent oracle first is what makes GREEN meaningful.
