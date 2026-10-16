---
name: sdd-implement
description: Execute SDD tasks with auto-tracking and token counting
tags: [sdd, implementation, coding]
---

Implement tasks from the SDD task board.

> **Critical rules (read first):**
> 1. **Skip done tasks** — never re-implement a task already marked `done`.
> 2. **Commit after every task** — one atomic commit per task, no batching.
> 3. **Lint and security gates are mandatory** — do not mark a task done until both pass.

**IMPORTANT — Commit authorization:** Invoking this skill is explicit user authorization to auto-commit after each task. Do NOT ask for commit confirmation — commit automatically as part of the pipeline. This overrides any default "ask before committing" behavior.

## Instructions

1. Use `search_project` to find prior context, related implementations, and known issues for this feature
2. Run `bash em tasks -f {slug}` to see all available tasks and their status — **skip any already `done`**
3. Use `mcp_run` to read the spec and plan for context:
   - `cat specs/{feature-slug}/spec.md`
   - `cat specs/{feature-slug}/plan.md`
4. Use `mcp_run` to read shared rules:
   - `cat specs/constitution.md`
   - `cat .em-sdd/rules.json` — apply `code_quality`, `confirm_before` and `engineering_principles` (SOLID / Clean Architecture / testing / observability) for this feature; name the principle ids bounding each task before writing
5. **For large files (>500 lines), use `search_project` instead of `cat`**
6. Load accumulated experience:
   # Prefer CLI: lower token cost than MCP
   ```bash
   bash em learnings --skill sdd-implement --slug {slug} --compaction
   ```
   - Use the returned learnings as context — avoid documented mistakes, reuse proven patterns

## What to implement

$ARGUMENTS

If a feature slug: implement the next `todo` tasks in dependency order.
If a specific task ID (e.g., `EM-MPS-BE-003`): implement just that task.
If empty: run `bash em tasks` to find the first feature with remaining `todo` tasks.

## Pre-flight: Submodule Branch Gate

**Run once before the first task.** Ensure every submodule that will be touched is on the correct feature branch.

1. Run `git submodule status` — check the current branch of each submodule (`git -C <path> branch --show-current`).
2. For each submodule whose files appear in the task list:
   - If it is on `feature/<slug>` → OK, proceed.
   - If it is on a **different branch** or **detached HEAD** → **BLOCKED**. Run `/ws-submodule-sync <slug>` to create/check out the feature branch, then re-verify.
   - If it has **uncommitted changes** → warn the user and pause. Do not implement until resolved.
3. If all affected submodules are on `feature/<slug>` (or no submodules are touched) → proceed to drift detection.

> Skip this gate only if the feature has zero submodule paths in its task list.

## Pre-flight: Written Requirements Gate

**Run once before the first task.** Verify that the spec was derived from written requirements — not only from images or prototypes:

1. Read `specs/{feature-slug}/spec.md` — scan for `[NEEDS CLARIFICATION]` markers.
2. If any `[NEEDS CLARIFICATION]` markers exist → **BLOCKED**. Respond:
   ```
   ⛔ BLOCKED — spec has unresolved [NEEDS CLARIFICATION] markers.

   These markers mean a behavioral rule, access pattern, or data scope was
   observed from an image/prototype/Figma but not yet confirmed in writing.
   I will not implement based on visual inference alone — assumptions lead to bugs.

   For each marker, the spec states what was observed visually. Please confirm
   whether that observation is correct, or provide the correct written answer.
   Once every marker is resolved with a written confirmation, re-run /sdd-implement.
   ```
3. If no markers → proceed to Requirement Drift Detection below.

## Pre-flight: Requirement Drift Detection

**Run once before the first task** (not per-task). Check whether input documents have changed since intake approved them:

1. Read `docs/input/.intake-passed.json` — if it doesn't exist, warn the user that intake was never run and ask whether to proceed or run `/sdd-intake` first.
2. For each file in `source_hashes`, recompute its SHA-256:
   ```bash
   sha256sum <file>
   ```
3. Compare against the recorded hash:
   - **All match** → proceed normally
   - **Any mismatch** → report which files changed and warn:
     ```
     ⚠️ DRIFT DETECTED — input documents changed since intake (assessed <date>):
        - <file>: CHANGED

     The spec/plan/tasks may be based on stale requirements.
     Recommended: re-run /sdd-intake, then /sdd-specify + /sdd-plan + /sdd-tasks
     Continue anyway? (user must confirm)
     ```
   - **File missing from disk** → treat as drift (file was deleted or moved)
4. If the user confirms to continue despite drift, log a learning:
   ```bash
   bash em record-learning --skill sdd-implement --slug {slug} --outcome friction --signal gotcha --content "Proceeded despite requirement drift in <files>" --agent claude
   ```

## Pre-flight: Harness Health Check

**Run once before the first task.** Takes ~2 seconds, zero model calls.

```bash
em sim skills lint
```

- **CLEAN** → proceed. No collision can cause the repair-prompt loop to pick the wrong skill.
- **COLLISION found** → warn with the owning skills and phrase:
  ```
  ⚠️  HARNESS WARNING: trigger collision detected
     'review changes' is claimed by both ws-review and sdd-review
     The repair-prompt loop may route to the wrong skill on BLOCKED responses.
     Continue anyway, or run /ws-skill-calibrate first to resolve.
  ```
  Do NOT block — the user decides. Log a learning and proceed.
- **MALFORMED / ORPHAN** → same: warn and continue.

This check is free and fast. Skipping it means a collision can silently misdirect
the agent during repair attempts without any visible signal.

## Pre-flight: Baseline Test Health

**Run once before touching any file.** Captures whether existing tests are green or broken
*before* your changes land — isolates pre-existing failures from regressions you introduce.

1. Select the tests with the shared `test-impact` planner. Do not hand-write a per-crate command: it
   misses reverse dependents (a `rust-core` change breaks `rust-server` tests that `-p rust-core` never runs).
   ```bash
   TI="python3 $SKILL_DIR/scripts/impact.py"   # SKILL_DIR: .claude/skills/test-impact, else ~/.claude/skills/test-impact
   $TI plan --files <files this task will modify>
   ```
   Follow the `test-impact` skill if it prints `FULL SUITE REQUIRED` or `unmapped`. For a language the
   planner has no adapter for (Go, Java, ...), use the project's own test command.

2. Run it (`$TI run --files <same files>`). Interpret the result:
   - **All tests pass (GREEN)** → note "baseline: N passing" and proceed normally.
   - **Some tests fail (RED)** → list the failing tests, mark them as **pre-existing failures**,
     log a learning, and continue with a warning:
     ```
     ⚠️ BASELINE: N tests already failing before this task starts.
        Pre-existing: [list test names]
        These are NOT regressions from this change. Track them separately.
     ```
     ```bash
     bash em record-learning --skill sdd-implement --slug {slug} --outcome friction --signal gotcha --content "Pre-existing test failures found before implementation: [list]. Unrelated to this change." --agent claude
     ```
   - **Test command not found** → note "no test suite detected" and proceed.

> Do NOT fix pre-existing failures as part of this task unless the task explicitly says to.
> If the same failure appears after your change, it is pre-existing — not a regression.


## Workflow for each task

### Step 1: Pre-check

1. Run `bash em tasks -f {slug}` — if this task is already `done`, skip it
2. Call `search_project` with the task description to find related code and prior attempts
3. Run `bash em update-task <task-id> --status in-progress`

### Step 1.5: RED — Write the Failing Test (TDD)

**Applies when the task ID line carries a `[TC:<id>]` or `[BH:<id>]` tag** (see `sdd-tasks`
TC & Behavior Coverage). Skip this step entirely for tasks with neither tag (INFRA/DOC/config-only
work) — proceed straight to Step 2.

1. Resolve the tag(s) to their source: `[TC:TC-007]` → the matching entry in `testcases.json`
   (`Pre-condition`/`Test steps`/`Expected result`); `[BH:UI-042]` → the matching entry in
   `specs/behaviors/views/current.jsonl` or the feature's `behaviors-snapshot.jsonl`
   (`given`/`when`/`then`).
2. Write (or extend) the automated test for this unit — using the project's existing test framework
   and file conventions found via `search_project` — asserting exactly that Given/When/Then. Do not
   write assertions the TC/behavior doesn't state; do not skip assertions it does state.
3. Run just that test. It must **fail** — and fail because the assertion doesn't hold yet (missing
   function, wrong return value, unimplemented branch), not because of a syntax error, import error,
   or test-runner misconfiguration. A red-for-the-wrong-reason test proves nothing; fix the test
   itself until the only remaining failure is the missing behavior.
4. Note "RED confirmed: `<test name>`" for the commit message. Now proceed to Step 2 — Step 2's job
   is to make this specific test pass, not to write code and hope it's covered later.

> **Why this exists**: code written before its test exists gets a test that asserts whatever the
> code happens to do — a circular check that can't catch a wrong implementation. Writing the test
> from the TC/behavior (an oracle independent of the code) first is what makes Step 4's green result
> mean something.


### Step 2: Implement

**Code Quality (summary — full rules in `.em-sdd/code-quality.md`):**
Follow project style exactly. Keep files small (~200 lines max with multiple responsibilities). Reuse existing components before creating new ones. Delete unused imports, balance all delimiters. Stay in task scope. Comments explain WHY, not WHAT.

**Design patterns:** Check `plan.md`'s Pattern Evaluation table before writing code. `APPLY` rows must be reflected in the implementation. `AVOID` rows are hard guards — if you find yourself writing code that resembles an anti-pattern listed there, stop and restructure. If a new pattern opportunity arises during implementation that wasn't in the plan, note it in the task commit message rather than silently introducing it.

**Responsive UI checklist (run for any task that touches HTML/CSS/templates):**
- Use Tailwind responsive prefixes (`sm:`, `md:`, `lg:`) or CSS media queries — no fixed pixel widths on containers.
- Verify layout at three widths before marking done: mobile (≥320px), tablet (≥768px), desktop (≥1280px).
- No horizontal scroll at any breakpoint.
- If the spec has a **Responsive Behavior** section, match it exactly. If it doesn't, apply sensible defaults and note the gap in the commit message.

**Prototype/design fidelity — 3-way diff (run for any task that implements a form, modal, dialog, or UI component):** Read `prototype-fidelity.md` for the step-by-step procedure.

1. Read the task description and referenced file paths
2. Implement the change — follow existing code patterns found via `search_project`. If Step 1.5 ran,
   the target is GREEN: make the failing test pass with the minimum correct implementation, no more.
3. **Code hygiene (re-read your own edit before saving):** import / `use` ONLY what the code actually references — delete any import you stop using; and balance every delimiter — each opening tag/bracket/brace/block (HTML/JSX/XML/Vue tags, `{}`, `()`, `[]`) MUST have its matching close. Never leave an unused import or an unclosed tag. These two are the most common defects and are checked by lint.

> **Automated verify gate (EM-IVG).** When implementation runs through the rust-core pipeline (War Room / `POST /api/sdd-tasks/implement`), a static **verify gate** runs automatically *after* files are written and *before* the security review: it checks delimiter/tag balance (blocking), flags unused imports (advisory), and runs the language toolchain when its manifest is present (blocking on real errors; skipped when the tool/manifest is absent or it times out). On a blocking failure the AI is re-prompted **exactly once** with the findings (one-shot self-correction); if it still fails the task ends `failed` with no commit. The outcome is surfaced as a `verify` block in the implement response alongside `review`/`tests`. The manual hygiene check above is the same discipline the gate enforces.

### Step 2b: Post-Schema Hook (Prisma projects only)

After any task that touches `prisma/schema.prisma` or adds/modifies a migration, **run `prisma generate` immediately** before proceeding to lint:

```bash
npx prisma generate
```

- Verify output says `Generated Prisma Client` with **no version mismatch warning**.
- If versions mismatch (`prisma@X.Y.Z` vs `@prisma/client@A.B.C`): regenerate using the client's exact version: `npx prisma@A.B.C generate`.
- Stage the generated client changes if tracked, or note in the commit message that `prisma generate` must be re-run in consuming environments.
- **HARD GATE**: do not mark a schema task done without confirming the generated client compiles against the new schema. A stale client causes runtime TS errors that per-file lint alone will not catch.
- **Verify via MCP tool** (preferred over manual check): call `check_schema_drift` with the `prisma_root` pointing to the BE submodule:
  ```
  check_schema_drift({ prisma_root: "resource-planning-be-nodejs" })
  ```
  `OK` → proceed. `DRIFT` → run the fix command it prints, then re-call until `OK`.

### Step 3: Lint Gate

Run the project linter **before** proceeding to tests. This catches syntax errors, unused imports, and formatting issues early:

> **Lint-only fixes (no logic change):** If the lint failure is purely mechanical (unused import, missing trailing comma, formatter disagreement) and you don't need to reason about the code, delegate to a cheap subagent instead of iterating inline:
> ```
> run_subagent({ runner: "local", prompt: "Fix this lint error in <file>:\n<error>\n\nFile content:\n<relevant snippet>" })
> ```
> Apply the returned patch, re-run lint to confirm, then continue. This is faster than a full inline retry loop for format-only issues.

1. **Scope to changed files only.** Run lint and typecheck ONLY on files you modified — not the whole project. This avoids reporting unrelated pre-existing errors as noise.
   - **Rust**: `cargo fmt -- --check {files}` and `cargo clippy -p <crate> -- -D warnings`
   - **JS/TS**: `npx eslint {files}` and `npx tsc --noEmit {files}` (or per-file if tsc doesn't support it, check only imports/exports compile)
   - **Python**: `ruff check {files}` or `flake8 {files}`
2. Detect language from manifest files (`Cargo.toml`, `package.json`, `pyproject.toml`)
3. **HARD GATE: lint/typecheck on your changed files MUST pass before the task can be marked done.** If it fails, fix the issues and re-run. Do NOT skip this, do NOT mark the task complete with errors remaining, do NOT proceed to commit. A task with lint/typecheck errors is not finished.
4. **Do NOT** run full-project checks per-task. Save that for the post-batch feature review.
5. Note lint result (PASS/FAIL + issues fixed) for the commit message.
6. **Design gate.** Run `em design-check` (add `--files {files}` for exactly your files). Errors block the task like lint errors; for each warning, fix it or record `em-allow: <RULE-ID> — <reason>` on the line. Name the `engineering_principles` ids that bound the change in the commit message body. Never edit a rule to make it pass.

### Step 4: Test Loop (max 3 attempts)

After implementation and lint pass, run tests to verify correctness:

1. If Step 1.5 ran, first re-run that specific test — confirm it is now GREEN. This is not optional
   and not the same check as "some test suite passed"; it is the one test written against the
   independent oracle for this exact task.
2. Use `mcp_run` to run the tests your change can affect, not the whole suite and not a single crate:
   ```bash
   $TI run                        # uncommitted changes vs HEAD; after per-task commits add --base <branch point>
   ```
   - Report its scope verbatim (`coverage: N of M known test targets`); never write "all tests pass".
   - On the last task of a feature, run `$TI run --base <main branch>` so everything on the branch is covered.
   - If no dedicated test exists and Step 1.5 didn't run, run a quick smoke check (e.g., import the
     module, call main function)

3. **If tests PASS** → proceed to Step 5 (security review)

4. **If tests FAIL** (attempt N of 3):
   - Analyze the error output
   - Attempt to fix the code based on the error
   - Re-run lint, then re-run the test

5. **If still failing after attempt 2** — check if it's a host-specific issue:
   - Indicators: missing binary, permission denied, port already in use, `/nix/store` path issues, display/GPU errors
   - If host-specific: try running in a container:
     ```
     podman run --rm -v .:/app -w /app rust:latest sh -c "cargo test {test}"
     ```
   - If no podman/docker available, or container also fails: this is a real bug

6. **After 3 failed attempts** — DEFER the task:
   - Revert your changes: `git checkout -- {changed-files}`
   - Create a follow-up fix task via `update_task`:
     - Set current task status to `todo` (back to queue)
     - Add notes with: error message, attempts made, whether it's host-specific
   - Log the deferral, then **move to the next task** — do not block the pipeline

### Step 5: Security Review Gate

**This is a mandatory gate — do not skip.** Review all changed files for security issues before committing:

1. Run `git diff --cached --name-only` (or `git diff --name-only` for unstaged) to list changed files
2. For each changed file, check for:
   - **Injection**: SQL, command, path traversal, template injection
   - **Secrets**: hardcoded API keys, tokens, passwords, connection strings
   - **XSS**: unescaped user input in HTML/templates
   - **Broken access control**: missing auth checks, privilege escalation paths
   - **Insecure config**: debug flags, permissive CORS, disabled TLS verification
   - **Dependency issues**: known-vulnerable imports, unnecessary `unsafe` blocks
3. **Verdict**: `[PASS]` or `[FAIL]`
   - On **FAIL**: fix the vulnerability, re-run lint, and re-check. Do not commit until resolved.
   - On **PASS**: record "Security: PASS" in the task notes and proceed to commit.

### Step 6: Auto-Commit & Update

On successful lint + tests + security review:

1. **Sync markdown**: Edit `specs/{feature-slug}/tasks.md` — change `[ ]` to `[x]` for this task
2. **Stage files**: `git add {changed-files} specs/{feature-slug}/tasks.md`
   - Do NOT use `git add -A` — only stage files related to this task
   - Never stage `.env`, credentials, or secrets files
3. **Commit** (pre-authorized — commit without asking the user, but do NOT use `--no-verify`; git hooks must run normally):
   ```
   git commit -m "feat(<feature-slug>): <task-description>

   Task: <task-id>
   Lint: PASS
   Tests: PASS (or N/A)
   Security: PASS"
   ```
4. **Capture commit hash**: `git rev-parse --short HEAD`
5. **Update status**: Run:
   ```bash
   bash em update-task <task-id> --status done --time <minutes> --notes "<summary with commit hash, lint result, test result, Security: PASS>" --tokens <total> --implementer <claude|gemini|human> --model <model-id>
   ```
6. Move to the next task in dependency order

### Token estimation guidance

Estimate tokens based on work done: ~4 tokens per word of context read, ~4 tokens per word generated.
A typical small task uses ~2000-5000 prompt tokens and ~1000-3000 completion tokens.
A complex multi-file task uses ~8000-15000 prompt tokens and ~3000-8000 completion tokens.

## Rules

- **Search before implementing** — always check RAG for prior context and related implementations
- **Skip done tasks** — never re-implement something already marked complete
- Respect dependency order: Setup tasks before User Story tasks, sequential before parallel
- Parallel tasks (marked [P]) can be done in any order within their phase
- At each phase checkpoint, pause and summarize what was completed
- Follow the constitution: no hardcoded paths, no premature abstractions, artifacts must be saved
- If a task is unclear or blocked, add a note via `bash em update-task <id> --notes "<reason>"` and skip to the next
- Do NOT implement tasks from a phase until all tasks in the previous phase are `done`
- **Never loop more than 3 times** on a failing test — defer and move on
- **Container fallback is optional** — only try when the error looks host/environment-specific
- **No unused imports, no unclosed tags** — before committing each file, verify every import is referenced and every opening tag/bracket/block is closed
- **Commit after every task** — do not batch commits across tasks; each task = one atomic commit
- **Never skip security review** — even for "trivial" changes; the gate is mandatory

## Post-Batch Feature Review

Read `post-batch-review.md` for the full post-batch checklist (diff review, quality gate sequence, token recording, feature status sync).

## Capture Learning

After each task run:
```bash
bash em record-learning --skill sdd-implement --slug {slug} --outcome <success|friction> --signal <mistake|positive|pattern> --content "<what went wrong + what to do instead OR brief note OR what worked and why>" --agent claude
```

## Compaction

When `query_learnings` reports compaction needed, merge all entries into `specs/.learnings/active.md` grouped by: Patterns That Work, Mistakes to Avoid, Gotchas, Workarounds. Footer: `<!-- compacted: {ISO timestamp} | entries: {count} -->`. Commit the file.

## Next Steps

After all tasks complete, run quality gates in order:

▶ `/ws-review`  — correctness, consistency, scope, missing tests
▶ `/ws-security`  — auth flows, injection chains, hardcoded secrets
▶ `/ws-lint`  — formatting and static analysis
▶ `/sdd-e2e <slug>`  — Playwright acceptance tests (web-UI projects only)
▶ `/sdd-behavior-audit <slug>`  — gap check between behavior store and implementation
▶ `/sdd-audit <slug>`  — AC coverage matrix: ✅/📎/⚠️/❌ per acceptance criterion
▶ `/ws-harness-scan`  — show cassette coverage and harness health across all features
▶ `/ws-skill-calibrate`  — fix trigger collisions and improve routing accuracy
