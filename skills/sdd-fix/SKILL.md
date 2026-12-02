---
name: sdd-fix
description: Diagnose and fix bugs with root cause analysis
tags: [sdd, bugfix, debugging]
---

Diagnose and fix a bug using structured analysis.

## Instructions

1. Use `search_project` to find related code, past fixes, and context around the bug area
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
3. **Consult `bug_patterns` and the bug ledger before diagnosing:**
   ```bash
   em fix brief --text "<bug description or error text>" [suspect files…]
   ```
   It lists the `.em-sdd/rules.json` patterns whose symptoms match (with their usual cause and the `check` to start the RCA from),
   bugs already in `specs/bugs/ledger.jsonl` that share words with the report (reuse one instead of adding a duplicate),
   and earlier `fix…` commits touching the files you name.
   If a pattern matches: start the RCA from its `check` field — skip re-deriving what is already known. State which pattern matched and why.
   If none matches (or the project defines no `bug_patterns`): do the full Phase 1 RCA, and add a new pattern entry at the end if the root cause proves to be a recurring anti-pattern (3+ similar commits in git log).
4. Use `mcp_run` to inspect the buggy code, logs, and related files
5. Use `bash em tasks` to check if this bug is already tracked
6. Load relevant experience:
   # Prefer CLI: lower token cost than MCP
   ```bash
   bash em learnings --skill sdd-fix --slug {slug-if-known} --compaction
   ```
   - Apply prior gotchas/mistakes to guide diagnosis

## Bug description

$ARGUMENTS

## Phase 0: Record the bug

Every bug with an observable wrong behavior is recorded in the append-only ledger `specs/bugs/ledger.jsonl` before diagnosis, so the fix can be locked later. Skip only pure formatting or unused-import fixes.

```bash
em bugs add --text "<description of the wrong behavior>"      # or: em bugs add --file <report.md>
em bugs add --text "<description>" --ref JIRA-412               # optional external key, stored verbatim, never fetched
```

The command prints the bug ID (`BUG-AIW-NNN`). Use it in the slug and in the commit message. Name the guard test `bug_aiw_NNN_<what>` (lower-case ID, `_` for `-`), or put the marker `BUG-AIW-NNN` in the guard file.

## Triage: scope the fix first

Before the full RCA pipeline, classify the bug:

- **Mechanical** (unused import, typo, format, off-by-one in a single expression) → use `em subagent` for a fast patch (needs `EM_ALLOW_AI_RUNNERS=1`; if it refuses, patch it yourself), skip to Phase 3:
  ```bash
  em subagent --runner local "Fix this issue:\n<error>\n\nRelevant code:\n<snippet>"
  ```
- **Logic / design** (wrong algorithm, missing auth check, data race, architectural flaw) → proceed with the full Phase 1 → 3 pipeline below.

When in doubt, use the full pipeline.

## Phase 1: Root Cause Analysis

Produce a `bugfix.md` with:

### Symptoms
- What is the observed behavior?
- What is the expected behavior?
- Steps to reproduce (if determinable from code inspection)

### Investigation
- Use `mcp_run` and `search_project` to trace the code path
- Identify the exact file(s), function(s), and line(s) where the bug originates
- Explain WHY the bug occurs (not just WHERE)

### Root Cause
- Single clear statement of the underlying cause
- Distinguish between the root cause and any symptoms/side effects

### Impact Assessment
- What else could be affected by this bug?
- Are there other callers of the buggy code path?
- Could the fix introduce regressions elsewhere?

## Phase 2: Fix Plan

### Proposed Changes
For each file to modify:
- File path and specific function/line
- What changes and why
- Before/after code snippets

### Regression Checklist
- [ ] Fix addresses root cause, not just symptoms
- [ ] The fix is locked by a guard test: `em bugs fix` exited 0 (Phase 3, step 5)
- [ ] Related callers verified for side effects
- [ ] Edge cases from Impact Assessment covered
- [ ] Constitution compliance (no hardcoded paths, no premature abstractions)

## Phase 3: Implementation

**Code Quality:** Follow `.em-sdd/code-quality.md` — project style, ≤200 lines, reuse components, no unused imports, stay in scope, comments explain WHY.
1. Derive a slug from the bug (e.g., `fix-rag-connection-leak`)
2. Create `specs/{slug}/bugfix.md` with the analysis from Phase 1 and 2
3. Apply the fix to the source files
4. Verify with the `test-impact` skill: `em test-impact run` runs the tests of the changed code
   and of its callers in dependent packages. That output is the evidence for the "related callers verified" checklist
   item; report its scope (`coverage: N of M`), and a failure that also fails on a clean checkout is pre-existing
5. **Lock the fix.** Commit the fix and its guard test together, then run `em bugs fix`. Read `references/phase3-commands.md` §1 for the full command flags, two-worktree verification semantics, runner examples, gitignored-file handling, and the waive fallback.
6. If a task exists in the board, run `bash em update-task <task-id> --status done --time <minutes> --notes "<summary>"` to mark it done
7. If no task exists, log the fix so it can be tracked
8. Gate the paper trail: `em fix check <slug>` exits 1 unless `specs/{slug}/bugfix.md` has Symptoms, Investigation, Root Cause,
   Impact Assessment, Proposed Changes and a fully ticked Regression Checklist, and every `BUG-…` id it cites is `fixed` or `waived` in the ledger.

## Phase 3b: Harness Verification (when cassettes exist)

Read `batch-and-harness.md` (Phase 3b section) — run after fix is applied, tests pass, and commit is made.

## Batch Mode — Audit Findings List

Read `batch-and-harness.md` (Batch Mode section) — invoked when `$ARGUMENTS` is a path to an audit report.

## Rules

- Always investigate before fixing — no blind patches
- Prefer minimal, targeted changes over broad refactors
- If the root cause is unclear after investigation, say so and list hypotheses ranked by likelihood
- If the bug reveals a design flaw that needs a larger refactor, note it but fix the immediate issue first
- Save the analysis to `specs/{slug}/bugfix.md` even for small fixes — future debugging benefits from the paper trail
- When finished, report: root cause (one sentence), files changed, and whether any follow-up work is recommended.

## Capture Learning
After the fix is applied. Read `references/phase3-commands.md` §2 for the `em record-learning` command with all flags and `--signal`/`--outcome` variants.
