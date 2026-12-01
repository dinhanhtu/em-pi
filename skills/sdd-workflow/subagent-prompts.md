# SDD Workflow — Subagent Prompts

Verbatim prompts to paste when spawning subagents via the `Agent` tool. Substitute `<slug>` and
`<input_doc>` before use. Each prompt is self-contained; the subagent reads committed git
artifacts fresh — no conversation context is passed.

---

## Stage 3 — Plan

```
Run the SDD planning pipeline for feature "<slug>".
Input doc is at: docs/input/<slug>.md

Steps:
1. Invoke /sdd-feature <slug> — this runs specify → plan → testcases → tasks.
   It produces specs/<slug>/{spec.md, plan.md, testcases.json, tasks.md}.
   Each phase is gated — proceed automatically when gates pass; stop only on exit 1.
2. Once /sdd-feature completes successfully, commit:
   git add specs/<slug> && git commit -m "feat(<slug>): add spec/plan/tasks"
3. Report: SUCCESS or FAILED with the error message.
```

---

## Stage 3b — Behaviors

```
Generate the behavior store for feature "<slug>".
Spec artifacts are at: specs/<slug>/ (already committed to git — read them fresh).

Steps:
1. Invoke /sdd-behaviors <slug>
   This produces specs/<slug>/behaviors.json — the independent oracle for test generation.
2. Once complete, commit:
   git add specs/<slug>/behaviors.json && git commit -m "feat(<slug>): add behavior store"
3. Report: SUCCESS or FAILED with the error message.
```

---

## Stage 4 — Implement & Track

```
Implement feature "<slug>" using the SDD pipeline.
All spec artifacts are at: specs/<slug>/ (committed to git — read them fresh).
Tasks are already imported into the lifecycle database by the planning phase.

Steps:
1. Invoke /sdd-implement <slug>
   This executes all tasks in specs/<slug>/tasks.md, respects dependencies,
   and auto-tracks task status in the lifecycle database.
   Do not pause for approval — run continuously through all tasks.
2. Report: SUCCESS (all tasks done) or FAILED with the failing task and error.
```

---

## Stage 5 — Post-Implementation Quality Gates

```
Run all post-implementation quality gates for feature "<slug>".
Implementation is committed to git — read changed files fresh via: git diff main...HEAD

Run these gates in order. Each gate must pass before proceeding to the next.

### 5a. Full Feature Review
Invoke /ws-review or review the diff manually:
  git diff main...HEAD --stat
  git diff main...HEAD
Check: correctness, consistency, scope creep, missing tests.
If issues found → fix and commit as "fix(<slug>): <description>", re-run review.
Proceed to 5b when review passes.

### 5b. Security Scan
Invoke /ws-security or scan changed files (git diff main...HEAD --name-only).
Check: auth/authz flows, injection chains, missing rate limiting/validation, hardcoded secrets.
If issues found → fix and commit as "security(<slug>): <description>".
Proceed to 5c when scan passes.

### 5c. Final Lint
Invoke /ws-lint. Fallbacks:
- Rust: cargo fmt --all -- --check && cargo clippy --all -- -D warnings
- JS/TS: npx eslint . --quiet or npm run lint
- Python: ruff check .
For mechanical lint failures (unused import, formatter disagreement, trivial typo) with no logic change needed, delegate to a cheap subagent: `em subagent --runner local "Fix this lint error:\n<error>\n\nCode:\n<snippet>"` (`-` reads the prompt from stdin; needs `EM_ALLOW_AI_RUNNERS=1`, otherwise fix it yourself) — apply the patch and re-run lint.
Fix and commit if needed, re-run until clean. Proceed to 5d when lint passes.

### 5d. E2E Tests (web-UI projects only)
For web-UI projects: invoke /sdd-e2e <slug> to run Playwright tests from testcases.json.
If tests fail → fix, commit as "fix(<slug>): e2e failures", re-run until clean.
Skip for non-UI projects (CLI tools, libraries, backend-only services).
Proceed to 5e when tests pass (or skipped).

### 5e. Behavior Audit
Invoke /sdd-behavior-audit <slug>.
- Divergences → fix code or spec, commit as "fix(<slug>): align with BH-NNN"
- Untested P1 behaviors → add missing tests
- Untested P2/P3 → add a row to `specs/<slug>/tasks.md` and run `em import-tasks <slug>`
- Stale tests → remove, commit as "test(<slug>): remove stale assertion for BH-NNN"
If specs/<slug>/behaviors.json does not exist, skip this gate.

### 5f. AC Coverage Check
Invoke /sdd-audit <slug> in spec AC-matrix mode.
Reads specs/<slug>/spec.md ACs; locates implementation evidence; produces specs/<slug>/ac-coverage.md.
- ❌ MISSING ACs → fix inline (S) or open sdd-feature (ML); do NOT mark done with MISSING ACs
- ⚠️ PARTIAL ACs → document limitation in task update; treat as MISSING if unintentional
- ✅ NEW / 📎 PRE-EXISTING → acceptable; commit ac-coverage.md
If spec.md does not exist (S-lane or direct implementation), skip this gate.

### 5g. Mark Done
After all gates pass, run:
  em update-feature-status <slug> done
Do not mark done until all applicable gates pass.

Report: DONE (all gates passed) or BLOCKED at gate <5x> with the issue.
```
