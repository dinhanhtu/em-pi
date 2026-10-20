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
