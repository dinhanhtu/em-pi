---
name: sdd-test
description: Run or generate unit tests for changed files
tags: [sdd, testing, unit-test]
---

Run unit tests for recently changed files, or generate tests if none exist.

## Instructions

1. Use `mcp_run` to identify changed files and detect the project language
2. Determine the test framework from manifest files
3. Use `query_learnings` to load relevant experience:
   - `query_learnings({ skill: "sdd-test", feature_slug: "{slug}", check_compaction: true })`
   - Apply prior learnings as context for this run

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

1. Find test files matching the changed source files:
   - JS/TS: `*.test.ts`, `*.spec.js`, `__tests__/*.js`
   - Python: `test_*.py`, `*_test.py`
   - Go: `*_test.go`
   - Rust: inline `#[cfg(test)]` or `tests/*.rs`
   - Java: `*Test.java` under `src/test/`
2. Run them with the appropriate runner via `mcp_run`
3. Report pass/fail with output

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

After completion, call `record_learning`:

```
record_learning({
  skill: "sdd-test",
  feature_slug: "{slug}",
  outcome: "success",
  signal_type: "positive",
  content: "Brief description of what was learned",
  context: "relevant details if friction occurred",
  agent: "claude"
})
```

Only record detailed learnings when:
- Something required retries or workarounds
- A non-obvious pattern proved effective
- A gotcha was discovered that future runs should know about

For clean, uneventful runs: record a minimal success signal.
