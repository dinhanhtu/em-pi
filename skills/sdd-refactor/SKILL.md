---
name: sdd-refactor
description: Plan and execute safe code refactors with impact analysis
tags: [sdd, refactor, code-quality]
---

Plan and execute a structured code refactor.

## Instructions

1. Use `search_project` to understand the current architecture and all usages of the target code
   Once the scope files are known, `em refactor brief <files> --name <short-name>` gathers the mechanical context in one call:
   next numbered slug, the tests that name or sit beside the files, import-shaped dependents, the active behaviors tied to them
   (cited by those tests, or named in the ledger text), and earlier `refactor.md` files covering the same code.
   Its dependents list is name-based; still grep or use LSP for re-exports and dynamic use before changing a signature.
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
3. Use `mcp_run` to inspect the code to be refactored and all its callers/dependents
4. Run `em tasks --status all` to check if this refactor is already tracked
5. Load relevant experience: `em learnings --skill sdd-refactor --slug {slug}` (add `--compaction` to see whether compaction is due)
   - Apply prior learnings as context for this run

## What to refactor

$ARGUMENTS

## Phase 0: Setup

### Derive Numbered Slug

Before starting audit work, compute the next available numbered slug:

```bash
em next-slug refactor-<slug>     # prints {NNN}-refactor-{slug}  (`em refactor brief --name <slug>` prints the same)
```

Example: if last is `042-feature-xyz`, next refactor is `043-refactor-auth-middleware`.

Use this numbered slug for all subsequent steps, directory paths, `em` commands, and MCP calls.

### Submodule Gate

Run before authoring any artifacts. Read `references/submodule-gate.md` (`em submodule-sync`: pull, feature branch, BLOCKED condition, report). Or invoke `/ws-submodule-sync <slug>`.

## Pre-flight: Baseline Test Health

**Run before writing a single line of refactor code.** A refactor must not break existing tests —
and you cannot detect breakage if you don't know the baseline.

Select the tests for every module in scope with the shared planner (the `test-impact` skill). It follows
reverse dependents, which a per-crate `cargo test -p <crate>` does not:

```bash
TI="em test-impact"
$TI run --files <files in refactor scope>
```

For a language the planner has no adapter for, use the project's own test command.

Record result as `baseline: N passing, M failing (pre-existing)`.
If baseline is RED, list the pre-existing failures so they are not confused with
regressions introduced by the refactor. Do NOT fix them here — that's `sdd-fix` work.


## Phase 1: Audit

Produce a thorough assessment of the current state:

### Read Project Store
Before analyzing current code, load the behavior ledger (`em refactor brief` lists the behaviors tied to the scope). Read `references/audit-steps.md` §1.

### Current State
- What does the code do today?
- Which files, functions, and modules are involved?
- Use `mcp_run` with `grep` to find ALL callers, importers, and dependents (start from the `em refactor brief` dependents list)

### Pain Points
- Why does this need refactoring? (duplication, complexity, performance, readability, coupling)
- Quantify where possible (e.g., "duplicated in 4 files", "function is 200 lines", "3 levels of nesting")

### Scope Boundary
- What is IN scope for this refactor?
- What is explicitly OUT of scope? (prevent scope creep)
- Are there adjacent areas that should NOT be touched?

### Compare Code vs Behaviors
After analyzing, diff implementation against active behaviors. Read `references/audit-steps.md` §2 for the Gap Type definitions (Type 1/2/3), report procedure, and gap-report-template.md pointer.

## Phase 2: Refactor Plan

### Target Architecture
- Describe the desired end state
- Before/after structure comparison

### Migration Steps
Ordered list of changes, each one independently testable:
1. Step description → files affected → verification method
2. Step description → files affected → verification method

### Safety Checklist
- [ ] All callers/importers identified and will be updated
- [ ] No public API signatures change without updating all consumers
- [ ] No behavioral changes — refactor preserves existing functionality
- [ ] Constitution compliance (portable, no premature abstractions, simplicity)
- [ ] Each step can be verified independently before proceeding to the next

### Risk Assessment
- What could break?
- What's the rollback strategy if something goes wrong?

## Phase 2b: Register & Import

Register the feature, import tasks, and record planning tokens. Read `references/register-import.md` §1 for the `em register-feature`, `em import-tasks`, and `em record-tokens` commands.

## Phase 3: Execution

**Code Quality (summary — full rules in `.em-sdd/code-quality.md`):**
Follow project style exactly. Keep files small (~200 lines max with multiple responsibilities). Reuse existing components before creating new ones. Delete unused imports, balance all delimiters. Stay in task scope. Comments explain WHY, not WHAT.

1. The numbered slug was derived in Phase 0
2. Save the audit and plan to `specs/{slug}/refactor.md`
3. Execute migration steps in order
4. After each step, verify correctness before proceeding
5. Update task status as you progress: `bash em update-task <slug>-<TASKID> --status in-progress` / `--status done`
6. **Verify tests are still green** — run `$TI run` (it re-selects from your actual changes; the baseline used `--files`):
   - All tests that were green before must still be green
   - Any new failures are regressions introduced by this refactor — fix before proceeding
   - Pre-existing failures (noted in baseline) are acceptable to remain

7. **AC coverage check** (if a `spec.md` exists for this slug):
   Run `/sdd-audit <slug>` in AC-matrix mode to confirm the refactor did not regress any
   acceptance criteria. A refactor should produce only ✅ NEW or 📎 PRE-EXISTING entries —
   any ❌ MISSING after a refactor means behavior was accidentally removed.

## Rules

- A refactor MUST NOT change behavior — if it does, it's a feature or a fix, not a refactor
- Execute in small, verifiable steps — never rewrite everything at once
- If you find bugs during the audit, document them but don't fix them in this refactor (create a separate `sdd-fix` follow-up)
- Grep for EVERY caller before changing any function signature or export
- Prefer renaming over deleting+recreating to preserve git blame history
- Save the analysis to `specs/{slug}/refactor.md` for documentation

When finished: read `references/register-import.md` §2 for the execution token and feature-status update commands.

3. Gate the document: `em refactor check <slug>` exits 1 unless `specs/{slug}/refactor.md` has every Phase 1/2 section
   (Current State, Pain Points, Scope Boundary, Behavior Gaps, Migration Steps, Safety Checklist, Risk Assessment) with content
   and every Safety Checklist item ticked. It warns when the behavior store has uncommitted changes. Fix what it reports.

4. Report: files changed, steps completed, and any follow-up items discovered during the refactor.

## Capture Learning

Follow `.em-sdd/capture-learning.md` (standard variant) with `skill: "sdd-refactor"`.
