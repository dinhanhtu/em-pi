---
name: sdd-e2e
description: Generate and run Playwright end-to-end tests for a feature from its testcases.json — transpiles the spec's Given/When/Then acceptance scenarios into executable browser tests, runs them against the app, and writes real results back. Use for web-UI projects after implement, when the user wants automated e2e/acceptance/browser tests for a feature.
tags: [sdd, testing, e2e, playwright]
---

Turn a feature's manual test cases (`specs/{slug}/testcases.json`) into executable Playwright
e2e tests, run them against the live app, and write the real pass/fail results back into
`testcases.json` so `/sdd-export-tests` reflects actual runs — not just "Not Run".

**Runner.** Detect the project's own Playwright first: a `playwright.config.{ts,js,mjs,cjs}` or
`@playwright/test` in `package.json`.
- **Present (project-native)** → write `*.spec.ts` tests in the project's runner, in its `testDir`
  (from the config, else `e2e/`) under `<testDir>/{slug}/`, using its config, fixtures and base URL.
  Run with `npx playwright test <testDir>/{slug}`. Never add a second Playwright or a new dependency.
- **Absent** → use `webapp-testing` as the execution engine (Python Playwright +
  `scripts/with_server.py` for server lifecycle) and write to `specs/{slug}/e2e/`. Do NOT add a Node
  test toolchain — the Python harness drives a target app in any language.

Below, `<e2e dir>` means `<testDir>/{slug}/` (project-native) or `specs/{slug}/e2e/` (Python harness).
`test-impact` derives the same directory from the config, so affected-e2e selection finds these tests.

This is a standalone, NON-BLOCKING step. It never gates a feature's `done` status and there is
no phase artifact validator for e2e. If the app can't boot or the project has no web UI, report
and exit cleanly — do not fail the pipeline.

## Feature

$ARGUMENTS

`<slug>` — the feature slug (directory under `specs/`). Optional flags: `--headed` (watch the
run), `--report-only` (regenerate the report from the last run without re-running).

## Instructions

0. Load relevant experience before starting:
   ```bash
   bash em learnings --skill sdd-e2e --slug {slug}
   ```
   Apply prior learnings as context for this run
1. **Web-UI gate.** Detect whether the target project has a web UI:
   - a `dev`/`start`/`serve` script in `package.json` plus a frontend dep (react/vue/svelte/vite/next/…),
     OR a served `index.html`/`public/`, OR a web server entrypoint (`manage.py runserver`,
     `flask run`, a Rust/Go HTTP server that serves HTML).
   - **No web UI** (CLI/library/pure-API project) → report "no web UI detected, skipping e2e" and
     exit 0. e2e is not universal like unit tests.
2. **Require test cases.** Read `specs/{slug}/testcases.json`. If missing, stop and tell the user to
   run `/sdd-testcases {slug}` first — that artifact is the source of truth for what to test.
3. **Reuse a running instance, else boot.** FIRST probe whether the app is already serving (e.g. the
   em dashboard via `em start` is a **singleton per project root** — trying to boot a second
   instance fails with "already running on port N"). If something answers, set `BASE_URL` to it and skip
   booting. Only if nothing is running: find the dev-server command + port (npm/pnpm/yarn script, framework
   default port, Procfile, backend run command) and start it via `with_server.py` (`--help` shows
   multi-server usage for an API+frontend split).
4. **Generate one Playwright test per test case** under `<e2e dir>`, named from the ID
   (`tc_001_<short_scenario>.spec.ts`, or `.py` for the Python harness). Tag it `@feature:{slug}` in the
   title so a run can be filtered with `--grep`. Map the structured fields:
   - `Pre-condition` (the Given) → `page.goto(...)` + any setup/auth/seed navigation.
   - `Test steps` (the When, numbered) → actions: `get_by_test_id`, `get_by_role`, `get_by_text`,
     `click`, `fill`, `select_option`.
   - `Expected result` (the Then) → assertions (`expect(...).to_be_visible()`, text/URL/state checks).
   - Always `page.wait_for_load_state('networkidle')` before inspecting a dynamic app.
5. **Reconnaissance before finalizing selectors.** Boot the app once, screenshot / inspect the rendered
   DOM, and derive real selectors from rendered state — prefer `data-testid`, then `role`, then `text`.
   Never hard-code a guessed CSS path.
6. **Honest gaps.** If a step or assertion cannot be mapped to a concrete selector/behavior from the
   spec, emit `test.skip(true, "TODO: <what's ambiguous>")` (Python harness: `pytest.skip(...)`) rather than a
   brittle guess. A skipped step is recorded as `Status: "Blocked"` — it must never be reported as Pass.
7. **Run** the suite headless (chromium) via `with_server.py`, capturing a screenshot + console log on
   failure into `<e2e dir>/artifacts/`.
8. **Write results back** into `specs/{slug}/testcases.json` for each test case:
   - `Status` → `"Pass"` / `"Fail"` / `"Blocked"` (Blocked = skipped/unmappable).
   - `Actual result` → what was observed (or the failure/skip reason).
   - `Tester` → `"sdd-e2e (playwright)"`.
   Keep the file valid JSON (no trailing commas).
9. **Emit** `specs/{slug}/e2e-report.json`: counts (pass/fail/blocked), per-case results, artifact paths,
   and the boot command used.

## Affected mode (large projects)

Re-running every feature's e2e after each change does not scale. Once features have an `<e2e dir>`,
ask the diff which ones a change can break instead of running them all:

```bash
python3 $SKILL_DIR/../test-impact/scripts/impact.py plan --base origin/main   # lists [e2e] steps per feature
python3 $SKILL_DIR/../test-impact/scripts/impact.py run  --base origin/main --tier e2e   # BASE_URL must point at the app
```

A feature is selected when its `tasks.md` names a changed file (backticked path or directory) or the change is
inside its `e2e/` directory; add `map` rules with `"tier": "e2e"` for screens and services that `tasks.md`
does not name (the `test-impact` skill). Report the scope as "affected e2e: N of M features", never "e2e passed".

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

Follow `.em-sdd/capture-learning.md` (standard variant) with `skill: "sdd-e2e"`.

▶ Next: `/sdd-behavior-audit <slug>`  — verify behavior store vs implementation before sign-off
