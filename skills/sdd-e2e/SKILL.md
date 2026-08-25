---
name: sdd-e2e
description: Generate and run Playwright end-to-end tests for a feature from its testcases.json — transpiles the spec's Given/When/Then acceptance scenarios into executable browser tests, runs them against the app, and writes real results back. Use for web-UI projects after implement, when the user wants automated e2e/acceptance/browser tests for a feature.
tags: [sdd, testing, e2e, playwright]
---

Turn a feature's manual test cases (`specs/{slug}/testcases.json`) into executable Playwright
e2e tests, run them against the live app, and write the real pass/fail results back into
`testcases.json` so `/sdd-export-tests` reflects actual runs — not just "Not Run".

**REQUIRED SUB-SKILL:** Use `webapp-testing` as the execution engine (Python Playwright +
`scripts/with_server.py` for server lifecycle). Do NOT reinvent browser automation or add a
Node test toolchain — the Python harness drives a target app in any language.

This is a standalone, NON-BLOCKING step. It never gates a feature's `done` status and there is
no phase artifact validator for e2e. If the app can't boot or the project has no web UI, report
and exit cleanly — do not fail the pipeline.

## Feature

$ARGUMENTS

`<slug>` — the feature slug (directory under `specs/`). Optional flags: `--headed` (watch the
run), `--report-only` (regenerate the report from the last run without re-running).

## Instructions

0. Use `query_learnings` to load relevant experience:
   - `query_learnings({ skill: "sdd-e2e", feature_slug: "{slug}", check_compaction: true })`
   - Apply prior learnings as context for this run
1. **Web-UI gate.** Detect whether the target project has a web UI:
   - a `dev`/`start`/`serve` script in `package.json` plus a frontend dep (react/vue/svelte/vite/next/…),
     OR a served `index.html`/`public/`, OR a web server entrypoint (`manage.py runserver`,
     `flask run`, a Rust/Go HTTP server that serves HTML).
   - **No web UI** (CLI/library/pure-API project) → report "no web UI detected, skipping e2e" and
     exit 0. e2e is not universal like unit tests.
2. **Require test cases.** Read `specs/{slug}/testcases.json`. If missing, stop and tell the user to
   run `/sdd-testcases {slug}` first — that artifact is the source of truth for what to test.
3. **Reuse a running instance, else boot.** FIRST probe whether the app is already serving (e.g. the
   AI Workspace dashboard via `em start` is a **singleton per project root** — trying to boot a second
   instance fails with "already running on port N"). If something answers, set `BASE_URL` to it and skip
   booting. Only if nothing is running: find the dev-server command + port (npm/pnpm/yarn script, framework
   default port, Procfile, backend run command) and start it via `with_server.py` (`--help` shows
   multi-server usage for an API+frontend split).
4. **Generate one Playwright script per test case** under `specs/{slug}/e2e/`, named from the ID
   (`tc_001_<short_scenario>.py`). Map the structured fields:
   - `Pre-condition` (the Given) → `page.goto(...)` + any setup/auth/seed navigation.
   - `Test steps` (the When, numbered) → actions: `get_by_test_id`, `get_by_role`, `get_by_text`,
     `click`, `fill`, `select_option`.
   - `Expected result` (the Then) → assertions (`expect(...).to_be_visible()`, text/URL/state checks).
   - Always `page.wait_for_load_state('networkidle')` before inspecting a dynamic app.
5. **Reconnaissance before finalizing selectors.** Boot the app once, screenshot / inspect the rendered
   DOM, and derive real selectors from rendered state — prefer `data-testid`, then `role`, then `text`.
   Never hard-code a guessed CSS path.
6. **Honest gaps.** If a step or assertion cannot be mapped to a concrete selector/behavior from the
   spec, emit `pytest.skip("TODO: <what's ambiguous>")` (or an early return + `# TODO:`) rather than a
   brittle guess. A skipped step is recorded as `Status: "Blocked"` — it must never be reported as Pass.
7. **Run** the suite headless (chromium) via `with_server.py`, capturing a screenshot + console log on
   failure into `specs/{slug}/e2e/artifacts/`.
8. **Write results back** into `specs/{slug}/testcases.json` for each test case:
   - `Status` → `"Pass"` / `"Fail"` / `"Blocked"` (Blocked = skipped/unmappable).
   - `Actual result` → what was observed (or the failure/skip reason).
   - `Tester` → `"sdd-e2e (playwright)"`.
   Keep the file valid JSON (no trailing commas).
9. **Emit** `specs/{slug}/e2e-report.json`: counts (pass/fail/blocked), per-case results, artifact paths,
   and the boot command used.

## Output

Report: web-UI verdict, app boot command + port, number of specs generated, pass/fail/blocked counts,
paths to `e2e/` and `e2e-report.json`, and any TODO/Blocked gaps that need human selectors.

## Rules

- **Reuse `webapp-testing`** for server lifecycle and Playwright — run its scripts with `--help`, treat
  them as black boxes, do not read their source into context unless customization is unavoidable.
- **Cover the spec, nothing more** — one spec per test case; do not invent flows absent from `testcases.json`.
- **Never modify the target app's source** to make a test pass. A failing test is a finding, not your bug
  to hide. (A generated spec that's wrong about the spec IS your bug — fix the spec.)
- **Never install into the target project** — the Playwright harness is the workspace's Python toolkit,
  not a new dependency in the project under test.
- **Headless chromium** unless `--headed` is passed. If Playwright's bundled browser can't launch
  (e.g. NixOS — dynamic-link failures), launch with `executable_path` pointing at a system chromium
  (`which chromium`) instead of running `playwright install`.
- Skipped/ambiguous → `Blocked`, never `Pass`. Honest gaps over brittle green.
- Recommend `/sdd-track {slug}` afterwards to record e2e time/tokens, and `/sdd-export-tests {slug}` when
  the team needs the updated run results as CSV for ITSM.

## Capture Learning

After completion, call `record_learning`:

```
record_learning({
  skill: "sdd-e2e",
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

▶ Next: `/sdd-behavior-audit <slug>`  — verify behavior store vs implementation before sign-off
