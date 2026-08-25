---
name: sdd-behavior-audit
description: Audit gaps between the behavior store and implementation/tests — find untested behaviors, unspecified code, divergences, and stale rules
tags: [sdd, qa, audit, gap-analysis, behaviors]
---

# Behavior Gap Audit

Compare the behavior store (`behaviors.jsonl`) against implementation and test coverage to surface:
- Untested behaviors (spec says X, no test covers it)
- Unspecified code (implementation does Y, no behavior rule for it)
- Divergences (store says X, code does Z)
- Stale tests (deprecated behavior still tested)

## Audit Dimensions

### Coverage Matrix
For each domain (UI, auth, business-logic, API, data, integration):
- Count total active behaviors
- Count behaviors with test coverage (manual testcases.json + unit tests + e2e)
- Identify gaps and divergences

### Severity Classification
- 🔴 **Critical**: Divergences — code contradicts spec
- 🟡 **Warning**: Untested P1 behaviors — critical paths without coverage
- 🟢 **Info**: Untested P2/P3 — lower priority, add to backlog
- ℹ️ **Cleanup**: Stale tests for deprecated behaviors

## Output

Produces a coverage matrix table and actionable recommendations:
- Which behaviors need tests
- Which code needs spec backing
- Which divergences need resolution (fix code or update spec)

## Workflow

### Step 1: Load Project Behavior Store

**Source**: `specs/behaviors.jsonl` (project-level store, not per-feature snapshots)

```javascript
const fs = require('fs');
const projectBehaviors = fs.readFileSync('specs/behaviors.jsonl', 'utf-8')
  .split('\n')
  .filter(Boolean)
  .map(line => JSON.parse(line));

// Filter for ACTIVE behaviors only
const activeBehaviors = projectBehaviors.filter(b => b.status === 'active');
```

**Important**: Audit against the **project store** (`specs/behaviors.jsonl`), not the feature snapshot (`specs/{slug}/behaviors-snapshot.jsonl`). This enables cross-feature regression detection.

### Step 2: Audit Implementation Coverage

For each active behavior:
1. **Check if code implements it**: Search for the function/module that should implement this behavior
   - Use `mcp_run` with `grep` to find relevant files
   - Manually verify the logic matches the `given/when/then`
2. **Flag gaps**:
   - **Divergence** (🔴): Code contradicts the behavior rule
   - **Missing** (🟡): No code found for this behavior
   - **Covered** (✅): Code correctly implements behavior

### Step 3: Audit Test Coverage

For each active behavior:
1. **Check unit tests**: Search for test files that assert this behavior
   - Use `mcp_run` with `grep` to find test assertions
2. **Check e2e tests**: Look for Playwright/Cypress tests covering this behavior
3. **Check manual testcases**: Read `specs/{slug}/testcases.json` files
4. **Flag gaps**:
   - **Untested P1** (🟡): Critical behavior with no test coverage
   - **Untested P2/P3** (🟢): Lower priority, note for backlog

### Step 4: Detect Cross-Feature Regressions

**This is the key advantage of auditing against the project store.**

When Feature A defined behavior `BH-001` and Feature B's code later broke it:
1. Audit Feature A's code against **all active behaviors** (not just Feature A's snapshot)
2. If `BH-001` is no longer implemented or contradicted, flag as **cross-feature regression**
3. Report which feature introduced the divergence (via `git blame` or recent commits)

### Step 5: Identify Stale Tests

For each test that references a behavior ID (via comments or test names):
1. Check if the behavior's `status` is `deprecated` or `superseded`
2. If YES → **Stale test** (ℹ️): Test asserts old behavior, should be removed or updated

### Step 6: Generate Audit Report

Produce `specs/{slug}/behavior-audit.md` with:

```markdown
# Behavior Audit Report: {slug}

**Date**: YYYY-MM-DD  
**Audited Against**: `specs/behaviors.jsonl` (project store)  
**Active Behaviors**: {count}

## Summary

| Finding Type | Count | Severity |
|--------------|-------|----------|
| Divergences | X | 🔴 Critical |
| Untested P1 | Y | 🟡 Warning |
| Untested P2/P3 | Z | 🟢 Info |
| Stale Tests | W | ℹ️ Cleanup |

## Divergences (Code contradicts spec)

- **BH-089** (auth, P1): System locks account after 5 failed login attempts
  - **Code**: Currently locks after 3 attempts (in `auth/login.js:45`)
  - **Action**: Run `/sdd-fix` to align code with spec OR update spec if intentional change

## Untested P1 Behaviors

- **BH-023** (business-logic, P1): System generates monthly report on last day of month
  - **Code**: Implemented in `reports/cron.js:12`
  - **Tests**: No unit test or e2e test found
  - **Action**: Add test coverage via `/sdd-testcases` or manual test

## Cross-Feature Regressions

- **BH-045** (ui, P1): Dashboard shows live user count
  - **Original Feature**: `010-dashboard`
  - **Broken By**: Feature `055-refactor-dashboard` removed `<LiveCounter>` component
  - **Action**: Run `/sdd-fix` to restore behavior or deprecate `BH-045` if intentional

## Stale Tests

- `test/auth.spec.js:23`: Asserts behavior `BH-001` (status: superseded by BH-089)
  - **Action**: Update test to assert `BH-089` instead, or remove if covered elsewhere

## Coverage Matrix by Domain

| Domain | Active Behaviors | Covered | Untested | Coverage % |
|--------|------------------|---------|----------|------------|
| auth | 12 | 10 | 2 | 83% |
| ui | 25 | 18 | 7 | 72% |
| api | 8 | 8 | 0 | 100% |
| business-logic | 15 | 12 | 3 | 80% |
| data | 10 | 9 | 1 | 90% |
| integration | 5 | 3 | 2 | 60% |

## Recommendations

1. 🔴 **Fix divergences first** — code behavior must match spec
2. 🟡 **Cover untested P1 behaviors** — critical paths need tests
3. 🟢 **Backlog untested P2/P3** — lower priority, document as tech debt
4. ℹ️ **Clean up stale tests** — remove or update deprecated assertions
```

## Integration

- Triggered after spec updates or behavior store changes
- Feeds into /sdd-testcases (guides what to generate next)
- Feeds into /sdd-behaviors (identifies missing rules)
- Notifies BA/Dev/QA based on finding severity
- **Detects cross-feature regressions** by auditing against the full project store

▶ Next (all gates green): mark feature done — `update_feature_status({ slug: "<slug>", status: "done" })`
▶ Next (divergences found): fix code/spec, commit, re-run audit until clean
