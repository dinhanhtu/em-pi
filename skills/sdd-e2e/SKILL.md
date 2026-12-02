---
name: sdd-e2e
description: Generate and run Playwright end-to-end tests for a feature from its testcases.json — transpiles the spec's Given/When/Then acceptance scenarios into executable browser tests, runs them against the app, and writes real results back. Use for web-UI projects after implement, when the user wants automated e2e/acceptance/browser tests for a feature.
tags: [sdd, testing, e2e, playwright]
---

Turn a feature's manual test cases (`specs/{slug}/testcases.json`) into executable Playwright
e2e tests, run them against the live app, and write the real pass/fail results back into
`testcases.json` so `/sdd-export-tests` reflects actual runs — not just "Not Run".

`em e2e` does the mechanical parts (web-UI gate, runner and directory, skeleton specs, recording
results). You do the judgment: real selectors, booting the app, running the browser.

**Runner.** `em e2e detect` picks it: the project's own Playwright (`playwright.config.*` or
`@playwright/test`) → `*.spec.ts` under `<testDir>/{slug}/`, never a second Playwright or new
dependency; otherwise the `webapp-testing` Python harness (`with_server.py` for server lifecycle) →
`test_*.py` under `specs/{slug}/e2e/` (the `test_` prefix is what pytest collects), no Node toolchain.
Below, `<e2e dir>` is that directory; `test-impact` derives the same one.

This is a standalone, NON-BLOCKING step. It never gates a feature's `done` status and there is
no phase artifact validator for e2e. If the app can't boot or the project has no web UI, report
and exit cleanly — do not fail the pipeline.

## Feature

$ARGUMENTS

`<slug>` — the feature slug (directory under `specs/`). Optional flags: `--headed` (watch the
run), `--report-only` (skip steps 4-6 and re-record the last run's report).

## Instructions

0. Load relevant experience before starting:
   ```bash
   bash em learnings --skill sdd-e2e --slug {slug}
   ```
   Apply prior learnings as context for this run
1. **Web-UI gate and runner.**
   ```bash
   em e2e detect {slug} [--url <app url>]   # --url or $BASE_URL probes whether the app already answers
   ```
   `web-ui: no` (CLI/library/pure-API project) → report "no web UI detected, skipping e2e" and exit 0.
2. **Require test cases.** If `specs/{slug}/testcases.json` is missing, stop and tell the user to
   run `/sdd-testcases {slug}` first — that artifact is the source of truth for what to test.
3. **Reuse a running instance, else boot.** If `detect` says the app answers, set `BASE_URL` and skip
   booting (the em dashboard via `em start` is a singleton per project root; a second boot fails
   with "already running on port N"). Otherwise start it with the boot script `detect` printed, or the
   project's dev-server command, via `with_server.py` (`--help` shows multi-server usage).
4. **Scaffold.** `em e2e scaffold {slug} --apply` writes one skeleton per test case, named from its ID,
   titled with the ID and `@feature:{slug}`, Given/When/Then as comments, `skip`ped with a TODO. It never
   overwrites, so re-running only adds new cases.
5. **Fill the skeletons, one per case.** Boot the app once, screenshot / inspect the rendered DOM, and derive
   real selectors from rendered state — prefer `data-testid`, then `role`, then `text`; never a guessed CSS path.
   - `Pre-condition` (Given) → `goto` + setup/auth/seed. `Test steps` (When) → actions.
     `Expected result` (Then) → assertions. `wait_for_load_state('networkidle')` before inspecting a dynamic app.
   - **Honest gaps.** If a step cannot be mapped to a concrete selector/behavior, keep the skeleton's
     `test.skip(true, "TODO: <what's ambiguous>")` / `pytest.skip(...)` with the specific reason. That records
     `Blocked`; it must never be reported as Pass.
6. **Run** headless chromium with the command `detect` printed (failure screenshots and logs into
   `<e2e dir>/artifacts/`). Project Playwright:
   `PLAYWRIGHT_JSON_OUTPUT_NAME=<e2e dir>/artifacts/results.json npx playwright test <e2e dir> --reporter=json --grep @feature:{slug}`;
   Python harness: `python3 -m pytest -q <e2e dir> --junitxml=<e2e dir>/artifacts/results.xml`.
   A failing run is a finding, not an error.
7. **Record.** `em e2e record {slug} --boot "<boot command>" --apply` (omit `--apply` to preview; `--report <file>` for a
   non-default report). It writes `Status` (Pass/Fail/Blocked), `Actual result` and `Tester` (`sdd-e2e (playwright)`)
   into `testcases.json` and emits `specs/{slug}/e2e-report.json` (counts, per-case results, artifacts, boot
   command). Cases the run never reached keep their status and are listed as `no result`; test titles that
   match no case are listed too — fix the title (it must contain the case ID).

## Affected mode (large projects)

Re-running every feature's e2e after each change does not scale. Once features have an `<e2e dir>`,
ask the diff which ones a change can break instead of running them all:

```bash
em test-impact plan --base origin/main   # lists [e2e] steps per feature
em test-impact run  --base origin/main --tier e2e   # BASE_URL must point at the app
```

A feature is selected when its `tasks.md` names a changed file (backticked path or directory) or the change is
inside its `e2e/` directory; add `map` rules with `"tier": "e2e"` for screens and services that `tasks.md`
does not name (the `test-impact` skill). Report the scope as "affected e2e: N of M features", never "e2e passed".

## Output

Report the `em e2e record` summary: web-UI verdict, boot command + port, specs scaffolded, pass/fail/blocked counts,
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
