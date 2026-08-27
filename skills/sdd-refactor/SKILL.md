---
name: sdd-refactor
description: Plan and execute safe code refactors with impact analysis
tags: [sdd, refactor, code-quality]
---

Plan and execute a structured code refactor.

## Instructions

1. Use `search_project` to understand the current architecture and all usages of the target code
2. Use `mcp_run` to read the constitution: `cat specs/constitution.md`
3. Use `mcp_run` to inspect the code to be refactored and all its callers/dependents
4. Use `list_tasks` to check if this refactor is already tracked
5. Use `query_learnings` to load relevant experience:
   - `query_learnings({ skill: "sdd-refactor", feature_slug: "{slug}", check_compaction: true })`
   - Apply prior learnings as context for this run

## What to refactor

$ARGUMENTS

## Phase 0: Setup

### Derive Numbered Slug

Before starting audit work, compute the next available numbered slug:

```bash
ls specs/ | grep -E '^[0-9]{3}-' | sort | tail -1 | grep -oE '^[0-9]+'
```

Add 1, zero-pad to 3 digits, prepend `refactor-` to the description slug: `{NNN}-refactor-{slug}`. 

Example: if last is `042-feature-xyz`, next refactor is `043-refactor-auth-middleware`.

Use this numbered slug for all subsequent steps, directory paths, `em` commands, and MCP calls.

### Submodule Gate

**Run this before authoring any artifacts.** Every submodule must be current before any work begins.

For every submodule in the repo:

```bash
git submodule status
```

Then for each submodule:

```bash
cd <submodule-path>

# Abort if dirty — uncommitted changes must be resolved first
git status --short   # must be empty; if not → BLOCKED

# Determine integration branch (prefer develop > dev > main > master)
INTEGRATION=$(git branch -r | grep -E 'origin/(develop|dev|main|master)' | head -1 | sed 's|origin/||' | xargs)

git fetch origin
git checkout $INTEGRATION
git pull origin $INTEGRATION

# Create feature branch for this refactor
git checkout -b feature/<slug>
```

**BLOCKED** if any submodule has uncommitted changes — do not pull or continue. Instruct the user to stash or commit changes in `<submodule-path>` first, then re-run.

If `feature/<slug>` already exists, check it out and warn that it may need rebasing onto the just-pulled integration branch.

Report after setup:

```
Submodules updated:
  ✓ <submodule-1>  →  <integration-branch> @ <short-sha> → feature/<slug>
  ✓ <submodule-2>  →  <integration-branch> @ <short-sha> → feature/<slug>
```

Alternatively, invoke `/ws-submodule-sync <slug>` to run this step in one command.

## Pre-flight: Baseline Test Health

**Run before writing a single line of refactor code.** A refactor must not break existing tests —
and you cannot detect breakage if you don't know the baseline.

Run the test suite for every module in scope:
- **JS/TS**: `npx jest --testPathPattern="<affected-modules>" --no-coverage`
- **Rust**: `cargo test -p <crate> 2>&1 | tail -20`
- **Python**: `pytest <affected-dir> -q 2>&1 | tail -20`

Record result as `baseline: N passing, M failing (pre-existing)`.
If baseline is RED, list the pre-existing failures so they are not confused with
regressions introduced by the refactor. Do NOT fix them here — that's `sdd-fix` work.


## Phase 1: Audit

Produce a thorough assessment of the current state:

### Read Project Store

**BEFORE** analyzing current code, load the project behavior store:

```javascript
const fs = require('fs');
let projectBehaviors = [];
if (fs.existsSync('specs/behaviors.jsonl')) {
  projectBehaviors = fs.readFileSync('specs/behaviors.jsonl', 'utf-8')
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line));
}
const activeBehaviors = projectBehaviors.filter(b => b.status === 'active');
```

This provides the oracle for comparing code vs. documented behaviors.

### Current State
- What does the code do today?
- Which files, functions, and modules are involved?
- Use `mcp_run` with `grep` to find ALL callers, importers, and dependents

### Pain Points
- Why does this need refactoring? (duplication, complexity, performance, readability, coupling)
- Quantify where possible (e.g., "duplicated in 4 files", "function is 200 lines", "3 levels of nesting")

### Scope Boundary
- What is IN scope for this refactor?
- What is explicitly OUT of scope? (prevent scope creep)
- Are there adjacent areas that should NOT be touched?

### Compare Code vs Behaviors

**After** analyzing current code, compare implementation against the active behaviors from the project store:

1. **For each active behavior** in relevant domains (based on scope):
   - Does the code implement this behavior?
   - If NO → **Gap Type 1**: Unimplemented behavior (missing feature or removed without deprecating the behavior)

2. **For each function/module in scope**:
   - Is this behavior documented in the project store?
   - If NO → **Gap Type 2**: Undocumented behavior (code implements something not in spec)

3. **Check cross-feature consistency**:
   - Does this code's behavior contradict any active behavior from other features?
   - If YES → **Gap Type 3**: Behavioral divergence (code drift from spec)

### Report Gaps

If gaps are found, add a **Behavior Gaps** section to `specs/{slug}/refactor.md`:

```markdown
## Behavior Gaps

### Gap Type 1: Unimplemented Behaviors (documented but not in code)

- **BH-023** (business-logic, P2): System generates monthly report on last day of month
  - **Impact**: Code does not implement this behavior
  - **Follow-up**: Run `/sdd-fix` to implement missing behavior OR `/sdd-behaviors-update deprecate BH-023` if no longer needed

### Gap Type 2: Undocumented Behaviors (code implements but not documented)

- **Function**: `calculateDiscount()` in `pricing.js`
  - **Behavior**: Applies 10% discount for orders over $100
  - **Impact**: No behavior entry exists for this rule
  - **Follow-up**: Run `/sdd-behaviors-update add` to document this behavior

### Gap Type 3: Behavioral Divergence (code contradicts active behavior)

- **BH-089** (auth, P1): System locks account after 5 failed login attempts
  - **Code**: Currently locks after 3 attempts (in `auth/login.js:45`)
  - **Impact**: Code behavior contradicts spec
  - **Follow-up**: Run `/sdd-fix` to align code with spec OR update spec if intentional

## Follow-up Actions

- [ ] `/sdd-fix` for unimplemented BH-023
- [ ] `/sdd-behaviors-update add` for `calculateDiscount()` rule
- [ ] `/sdd-fix` for auth lock mismatch
```

**If no gaps found**, include:

```markdown
## Behavior Gaps

None — all active behaviors are implemented and all code behaviors are documented.
```

**IMPORTANT**: This is a **READ-ONLY** audit. Do NOT modify `specs/behaviors.jsonl` during a refactor. Gaps are reported for follow-up actions only.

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

After completing the refactor plan, register it in the project tracking system:

### Register Feature

```
register_feature({
  slug: "<slug>",
  name: "<short-name>",
  description: "<one-line description>",
  priority: "P2",
  complexity: "medium",
  category: "refactor"
})
```

### Import Tasks

If the refactor plan includes a task breakdown in `specs/<slug>/tasks.md`, import it:

```
import_tasks({ slug: "<slug>" })
```

### Record Planning Tokens

```
record_pipeline_tokens({
  slug: "<slug>",
  spec_tokens: <N>,
  plan_tokens: <N>,
  tasks_tokens: <N>,
  time_mins: <total_elapsed>,
  implementer_type: "claude",
  implementer_model: "<model>"
})
```

Estimate tokens: ~4 tokens/word for context read + generated text. Audit phase ~5–10k, plan ~10–20k. When unsure, use the midpoint.

## Phase 3: Execution

**Code Quality (summary — full rules in `.em-sdd/code-quality.md`):**
Follow project style exactly. Keep files small (~200 lines max with multiple responsibilities). Reuse existing components before creating new ones. Delete unused imports, balance all delimiters. Stay in task scope. Comments explain WHY, not WHAT.

1. The numbered slug was derived in Phase 0
2. Save the audit and plan to `specs/{slug}/refactor.md`
3. Execute migration steps in order
4. After each step, verify correctness before proceeding
5. Update task status as you progress: `update_task({ task_id: "<slug>-<TASKID>", status: "in-progress" | "done" })`
6. **Verify tests are still green** — run the same test command used in the Pre-flight baseline:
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

When finished:

1. **Record execution tokens**:
   ```
   record_pipeline_tokens({
     slug: "<slug>",
     implement_tokens: <N>,
     time_mins: <execution_elapsed>,
     implementer_type: "claude",
     implementer_model: "<model>"
   })
   ```

2. **Update feature status**:
   ```
   update_feature_status({ slug: "<slug>", status: "done" })
   ```

3. Report: files changed, steps completed, and any follow-up items discovered during the refactor.

## Capture Learning

After completion, call `record_learning`:

```
record_learning({
  skill: "sdd-refactor",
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
