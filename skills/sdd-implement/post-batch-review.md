# Post-Batch Feature Review

Run after completing ALL tasks in a batch (or the entire feature).

## 1. Full diff review

Run `git diff main...HEAD --stat` (or the appropriate base branch) to see all changes made across the feature. Review for:
- **Correctness**: bugs, edge cases, off-by-one errors across the full changeset
- **Consistency**: naming conventions, code style, patterns match the rest of the codebase
- **Scope creep**: changes outside the feature's stated scope
- If issues found: fix them, lint, and commit as `fix(<feature-slug>): <description>`

## 2. Security scan (full feature)

Run a security scan across all files changed in the feature:
```bash
git diff main...HEAD --name-only
```
Then review the full set for cross-cutting security concerns that per-task reviews might miss:
- Auth/authz flows spanning multiple files
- Data flow from input to storage (injection chains)
- New API endpoints missing rate limiting or validation
- If issues found: fix, lint, commit as `security(<feature-slug>): <description>`

## 3. Lint final check

Run full project lint one final time to catch any regressions:
- **Rust**: `cargo fmt --all -- --check && cargo clippy --all -- -D warnings`
- **JS/TS**: `npx eslint . --quiet` or `npm run lint`
- Fix any issues and commit.

## 4. Behavior audit

Run `/sdd-behavior-audit <slug>` to compare the behavior store against implementation + unit tests + e2e:

- **Divergences** (code contradicts spec) → fix code or update spec, then commit as `fix(<slug>): align with BH-NNN`
- **Untested P1 behaviors** → add missing tests immediately; do not sign off with uncovered P1s
- **Untested P2/P3** → record a follow-up in the report (the task board has no create-task command: add a row to `specs/<slug>/tasks.md` and run `em import-tasks <slug>`), note in the report
- **Stale tests** (deprecated behavior still asserted) → remove the test, commit as `test(<slug>): remove stale assertion for BH-NNN`

If `behaviors.jsonl` does not exist (behaviors step was skipped), note it and continue — audit is a no-op without the oracle.

## 4b. AC Coverage Check

Run `/sdd-audit <slug>` in slug (AC-matrix) mode to verify every acceptance criterion
in the spec is satisfied by the implementation:

```bash
# Reads specs/<slug>/spec.md ACs and locates implementation evidence
# Produces specs/<slug>/ac-coverage.md
```

Classify each AC: ✅ NEW | 📎 PRE-EXISTING | ⚠️ PARTIAL | ❌ MISSING

- **❌ MISSING** → **HARD GATE — feature is NOT done.** Fix inline if small (S/XS lane). For larger gaps, open a follow-up task (a row in `specs/<slug>/tasks.md`, then `em import-tasks <slug>`), link it to the MISSING AC ID, and get explicit user sign-off before closing the feature. Record a learning noting the gap.
- **⚠️ PARTIAL** → document the gap. If intentional (out of scope, follow-up planned), note reason in the task update. If unintentional, treat as MISSING.
- **📎 PRE-EXISTING** → acceptable. Note it so reviewers know the AC was not newly implemented.

If `spec.md` does not exist (S-lane change or direct implementation), skip this step.
Commit `ac-coverage.md` alongside the final cleanup commit.

## 4c. Harness failure analysis

After all tasks complete, examine any deferred tasks for patterns:

```bash
# List deferred tasks and their last error
em tasks -f <slug> --status failed
```

Classify each deferral by gate type:
- **verify-blocked N times**: the repair prompt is not communicating the error clearly.
  → If 2+ defers of this type: suggest `ws-harness-tune` focused on `build_repair_prompt`.
- **BLOCKED response N times**: the agent is missing context.
  → Check if the spec/plan context is being loaded correctly (`load_context` in pipeline).
- **test-failure N times**: the agent generates code that fails tests but not verify.
  → Review the system prompt for language-specific test conventions.

If **2 or more defers share the same gate type**, print:
```
🔧 HARNESS PATTERN DETECTED
   2x verify-blocked defers on tasks [EM-XXX-BE-004, EM-XXX-BE-007]
   This may indicate a systemic repair-prompt issue, not a task-specific bug.
   Run /ws-harness-tune to improve the repair prompt using these cassettes.
   (First run `em sim record <slug>` to capture the deferred tasks as cassettes.)
```

**Optional — create a replay baseline** (costs one re-run, user decides):

```bash
em sim record <slug>   # re-runs implement with recording enabled
                       # saves cassettes to tests/sim/cassettes/<slug>/
                       # future: em sim replay <slug> verifies harness changes
                       #         offline with zero model calls
```

Skip this if the feature had no deferrals and you do not plan to tune the harness.
Run it if you want a regression test for this feature's implement patterns.

## 5. Sync feature status

- All tasks done → `em update-feature-status <slug> done`
- Some done, some deferred → `em update-feature-status <slug> in-progress`

## 6. Report

When finished with a batch, report:
- Tasks completed (with commit hashes)
- Tasks deferred (with reasons)
- Lint: PASS/FAIL (issues fixed)
- Security: PASS/FAIL (issues fixed)
- Total time and token estimate
- Feature status synced
