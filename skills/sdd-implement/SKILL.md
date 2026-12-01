---
name: sdd-implement
description: Execute SDD tasks with auto-tracking and token counting
tags: [sdd, implementation, coding]
---

Implement tasks from the SDD task board.

**Hard rules:**
- **Skip done tasks** — never re-implement a task already marked `done`.
- **Commit after every task** — one atomic commit per task; no batching.
- **Lint + security gates are mandatory** — both must pass before marking `done`.
- **Commit is pre-authorized** — invoking this skill authorizes auto-commit; never ask for confirmation.

## What to implement

$ARGUMENTS

- Feature slug → implement next `todo` tasks in dependency order (Setup before User Story; sequential before parallel; no phase-N task until all phase-N−1 tasks are `done`).
- Specific task ID (e.g., `EM-MPS-BE-003`) → implement that task only.
- Empty → `bash em tasks` to find the first feature with remaining `todo` tasks.

Parallel tasks (marked `[P]`) may be done in any order within their phase. At each phase checkpoint, pause and summarize what was completed.

## Setup (run once per session)

1. `search_project` — find prior context, related implementations, known issues
2. `bash em tasks -f {slug}` — review all tasks; note done ones to skip
3. Via `mcp_run`: `cat specs/{slug}/spec.md` and `cat specs/{slug}/plan.md`
4. Via `mcp_run`: `cat specs/constitution.md` and `cat .em-sdd/rules.json` — apply `code_quality`, `confirm_before`, `engineering_principles`; note principle IDs bounding each task
5. Files >500 lines → use `search_project` instead of `cat`
6. Load learnings: `bash em learnings --skill sdd-implement --slug {slug} --compaction`

## Pre-flight gates (run once before first task)

| Gate | Check | On failure |
|------|-------|------------|
| **Submodule branch** | Each touched submodule on `feature/{slug}`; `git -C <path> branch --show-current` | BLOCK → `/ws-submodule-sync {slug}`, re-verify; uncommitted changes → pause, do not implement |
| **Written requirements** | `cat specs/{slug}/spec.md` — scan for `[NEEDS CLARIFICATION]` markers | BLOCK — list each marker; ask user to confirm or correct; re-run after all resolved |
| **Requirement drift** | `sha256sum <file>` each entry in `docs/input/.intake-passed.json` `source_hashes`; all match | WARN + ask to continue; if proceed, log learning; missing file = drift |
| **Harness health** | `em sim skills lint` | Non-blocking — WARN on collision/malformed/orphan with owning skills; user decides; log learning |
| **Baseline tests** | `$TI plan + run --files <files this task will modify>` | GREEN → note "baseline: N passing"; RED → list as pre-existing, log learning, WARN and continue; not found → note and continue |

> `docs/input/.intake-passed.json` absent → warn "intake never run"; ask whether to run `/sdd-intake` first.  
> `$TI` = `python3 $SKILL_DIR/scripts/impact.py` (`.claude/skills/test-impact` or `~/.claude/skills/test-impact`). Follow the `test-impact` skill if it prints `FULL SUITE REQUIRED` or `unmapped`.  
> Do NOT fix pre-existing failures as part of this task.

Drift confirm: log `bash em record-learning --skill sdd-implement --slug {slug} --outcome friction --signal gotcha --content "Proceeded despite requirement drift in <files>" --agent claude`
Baseline RED: log `bash em record-learning --skill sdd-implement --slug {slug} --outcome friction --signal gotcha --content "Pre-existing test failures found before implementation: [list]. Unrelated to this change." --agent claude`

## Workflow for each task

### Step 1: Pre-check

1. `bash em tasks -f {slug}` — if already `done`, skip
2. `search_project` with task description — find related code and prior attempts
3. `bash em update-task <task-id> --status in-progress`

### Step 1.5: RED — Write failing test

*Applies only when task carries `[TC:<id>]` or `[BH:<id>]` tag; skip for INFRA/DOC/config tasks.*

Read `references/tdd-step.md`. Summary: resolve tag → write test from TC/BH oracle → run → confirm it fails for the right reason (missing behavior, not syntax/import error) → note "RED confirmed: `<test name>`".

### Step 2: Implement

- Follow project style; files ≤200 lines; reuse before creating; delete unused imports; balance all delimiters; stay in task scope; comments = WHY only. Follow the constitution: no hardcoded paths, no premature abstractions, artifacts must be saved.
- Check `plan.md` Pattern Evaluation: `APPLY` rows must appear in implementation; `AVOID` rows are hard guards — if you find yourself writing a listed anti-pattern, restructure. New pattern opportunities not in the plan → note in the commit message, do not silently introduce.
- **UI tasks — component reuse (check first):** Before writing any new FE component, read `docs/components-guide.md` (the live catalog produced by `/sdd-styleguide`). Every primitive listed there — buttons, inputs, badges, modals, tables, tabs, cards — must be imported and reused, not re-implemented. If `docs/components-guide.md` doesn't exist yet, run `search_project` for a shared `components/ui/` or `src/ui/` barrel export and check it manually. Creating a duplicate component when one already exists in the project's shared layer is a defect.
- **UI tasks:** Tailwind responsive prefixes (`sm:`, `md:`, `lg:`); verify at 320px/768px/1280px; no horizontal scroll. Match spec's Responsive Behavior section if present; if absent, apply sensible defaults and note the gap in the commit message.
- **Form/modal/dialog tasks:** run prototype 3-way diff — read `prototype-fidelity.md`.
- **Code hygiene (check before saving):** no unused imports; every opening delimiter/tag has a matching close. These are the most common defects and are caught by lint.
- If Step 1.5 ran: target is GREEN on that specific test; minimum correct implementation, no more.

> **Automated verify gate (EM-IVG):** When running via rust-core pipeline (`POST /api/sdd-tasks/implement`), a static gate checks delimiter/tag balance (blocking) and unused imports (advisory) after files are written, before security review. On blocking failure the AI is re-prompted once (one-shot self-correction); second failure ends the task as `failed` with no commit.

### Step 2b: Post-schema hook (Prisma projects only)

Read `references/schema-hook.md` when any task touches `prisma/schema.prisma` or adds/modifies a migration.

### Step 3: Lint gate

Scope to changed files only. Detect language from manifest (`Cargo.toml` / `package.json` / `pyproject.toml`).

- Rust: `cargo fmt -- --check {files}` then `cargo clippy -p <crate> -- -D warnings`
- JS/TS: `npx eslint {files}` then `npx tsc --noEmit {files}`
- Python: `ruff check {files}` or `flake8 {files}`

**HARD GATE:** lint/typecheck on changed files must pass before `done`. Fix and re-run; do not skip; do not mark done with errors remaining.

Also: `em design-check --files {files}` — errors block like lint; warnings require fix or `em-allow: <RULE-ID> — <reason>` inline. Never edit a rule to make it pass. Name the `engineering_principles` IDs in the commit body. Note lint result (PASS/FAIL + issues fixed) for the commit message.

Lint-only mechanical fixes (unused import, format): delegate via `em subagent --runner local` with file + error snippet (needs `EM_ALLOW_AI_RUNNERS=1`; if it refuses, fix it yourself); apply patch, re-run lint to confirm.

Do NOT run full-project lint per-task (save for post-batch review).

### Step 4: Test loop (max 3 attempts)

Read `references/test-loop.md`. Summary:
1. If Step 1.5 ran, re-run that specific test first — must be GREEN.
2. `$TI run` (uncommitted vs HEAD); report scope verbatim; on last task: `$TI run --base <main>`.
3. PASS → Step 5. FAIL → fix + re-lint + re-test (up to 3 attempts).
4. After 3 failures: `git checkout -- {changed-files}`; `bash em update-task <task-id> --status todo --notes "<error, attempts, host-specific>"` ; move to next task.

If a task is unclear or blocked (not test-related): `bash em update-task <id> --notes "<reason>"` and skip to the next.

### Step 5: Security review gate

**Mandatory — no exceptions, including "trivial" changes.**

`git diff --cached --name-only` (or `git diff --name-only` for unstaged). For each changed file check: injection (SQL/cmd/path/template), secrets (hardcoded keys/tokens/passwords/connection strings), XSS (unescaped user input in HTML/templates), broken access control (missing auth checks), insecure config (debug flags, permissive CORS, disabled TLS), dependency issues (known-vulnerable imports, unnecessary `unsafe` blocks).

Verdict: `[PASS]` → record "Security: PASS" in task notes, proceed. `[FAIL]` → fix, re-lint, re-check; do not commit until resolved.

### Step 6: Auto-commit & update

1. Edit `specs/{slug}/tasks.md` — `[ ]` → `[x]` for this task
2. `git add {changed-files} specs/{slug}/tasks.md` — no `git add -A`; never stage `.env`/secrets
3. Commit (pre-authorized — do NOT use `--no-verify`; hooks must run):
   ```
   git commit -m "feat({slug}): <task-description>

   Task: <task-id>
   Lint: PASS
   Tests: PASS (or N/A)
   Security: PASS"
   ```
4. `git rev-parse --short HEAD` — capture hash
5. `bash em update-task <task-id> --status done --time <minutes> --notes "<summary with commit hash, lint, test, Security: PASS>" --tokens <total> --implementer <claude|gemini|human> --model <model-id>`
6. Move to next task in dependency order

## Post-task actions

**Capture learning** (after each task):
```bash
bash em record-learning --skill sdd-implement --slug {slug} --outcome <success|friction> --signal <positive|friction|gotcha|workaround|decision> --content "<what went wrong / what worked and why>" --agent claude
```

**Compaction** (when `em learnings --compaction` reports it needed): merge all entries into `specs/.learnings/active.md` grouped by Patterns That Work / Mistakes to Avoid / Gotchas / Workarounds. Footer: `<!-- compacted: {ISO timestamp} | entries: {count} -->`. Commit.

**Token estimation:** ~4 tokens/word read + generated. Small task: ~2k–5k prompt, ~1k–3k completion. Complex multi-file: ~8k–15k prompt, ~3k–8k completion.

## Post-batch review

Read `post-batch-review.md` for the full checklist (diff review, full security scan, lint final check, behavior audit, AC coverage, harness failure analysis, feature status sync, report).

## Next steps (after all tasks complete)

```
/ws-review                   — correctness, consistency, scope, missing tests
/ws-security                 — auth flows, injection chains, hardcoded secrets
/ws-lint                     — formatting and static analysis
/sdd-e2e {slug}              — Playwright acceptance tests (web-UI projects only)
/sdd-behavior-audit {slug}   — gap check: behavior store vs implementation
/sdd-audit {slug}            — AC coverage matrix per acceptance criterion
/ws-harness-scan             — cassette coverage and harness health
/ws-skill-calibrate          — fix trigger collisions and improve routing accuracy
```
