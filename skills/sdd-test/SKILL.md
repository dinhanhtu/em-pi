---
name: sdd-test
description: Run or generate unit tests for changed files
tags: [sdd, testing, unit-test]
---

Run unit tests for recently changed files, or generate tests if none exist.

## Instructions

1. Use `mcp_run` to identify changed files and detect the project language
2. Determine the test framework from manifest files
3. Load relevant experience before starting:
   ```bash
   bash em learnings --skill sdd-test --slug {slug}
   ```
   Apply prior learnings as context for this run

## What to test

$ARGUMENTS

If a task ID (e.g., `my-feature-T003`): find and run tests for that task's files.
If file paths: run tests for those specific files.
If "generate" + file path: generate a new test file for the given source.
If empty: detect and run tests for uncommitted changed files.

## Language Detection

Detect the project language from manifest files:
- **JavaScript/TypeScript**: `package.json` → vitest, jest, or mocha
- **Python**: `pyproject.toml`, `setup.py`, `pytest.ini` → pytest or unittest
- **Go**: `go.mod` → `go test`
- **Rust**: `Cargo.toml` → `cargo test`
- **Java**: `pom.xml` → `mvn test` / `build.gradle` → `gradle test`

## Workflow

### Mode: Run existing tests

1. Run the bug regression lock first (read-only, takes seconds):
   ```bash
   em bugs verify
   ```
   A non-zero exit is a **failed gate**: report every violation line (`guard … missing in …`, `… is disabled`, ledger errors),
   skip the unit tests below, and stop. Fix the guard or record a decision with `em bugs waive <id> --reason … --owner …`.
2. Plan with the shared selector (the `test-impact` skill). It maps changed files to the owning package,
   its reverse dependents and the tests that reference the changed symbols (cargo, python, jest/vitest):
   ```bash
   TI="python3 $SKILL_DIR/scripts/impact.py"   # SKILL_DIR: .claude/skills/test-impact, else ~/.claude/skills/test-impact
   $TI plan                         # uncommitted changes; for given paths: $TI plan --files <paths>
   ```
3. Run it with `$TI run` (same arguments) via `mcp_run`. Schema/migration changes are followed to the code and
   tests that mention the same tables; heavier tiers: `--tier integration`, `--tier e2e` (needs a running app)
4. If the plan says `FULL SUITE REQUIRED` or lists `unmapped` files, follow the `test-impact` skill
5. Languages the selector has no adapter for (Go, Java, ...): find tests by convention and run them with
   the runner from Language Detection above:
   - Go: `*_test.go`
   - Java: `*Test.java` under `src/test/`
6. Report the `em bugs verify` result, pass/fail with output, and the selector's scope line (`coverage: N of M known test targets`)

### Mode: Generate tests

1. Read the source file
2. Write a test file following the project's conventions:
   - Name: match the source (e.g., `utils.js` → `utils.test.js`, `handler.py` → `test_handler.py`)
   - Place in the same directory or the project's test directory
   - Import the source and test core behavior
   - Cover happy path + at least one edge case
3. Run the generated test to verify it passes
4. If it fails, fix the test (not the source)

## Output

Report:
- Language detected
- Test runner used
- Files tested
- Pass/fail result
- Failure output (if any)
- If generating: the test file path created

## Rules

- Never install packages — if the runner isn't locally available, report it and stop
- Test the generated file ONLY, not the full suite
- If generating tests, follow the project's existing test style (find an example first)
- A generated test that fails on a passing source = your bug, fix it
- Keep tests focused: test behavior, not implementation details

## Capture Learning

Follow `.em-sdd/capture-learning.md` (standard variant) with `skill: "sdd-test"`.
