# tc-coverage.md Template

Write `specs/{slug}/tc-coverage.md` using this template — fill in every table row:

````markdown
# Test Case Coverage Matrix — {slug}

Generated: {date}

## FR Coverage

| FR ID | Description (short) | Covered by | Status |
|-------|--------------------|-----------:|--------|
| {PROJ}-FEAT-FR-001 | … | TC-001, TC-007 | ✅ |
| {PROJ}-FEAT-FR-027 | … | — | ❌ MISSING |

## User Story Coverage

| US | Test cases | Status |
|----|-----------|--------|
| US1 | TC-001, TC-002 | ✅ |

## Edge Case Coverage

| Edge case | Test case | Status |
|-----------|-----------|--------|
| <name> | TC-XYZ | ✅ |

## Summary
- FRs covered: N / N
- User stories covered: N / N
- Edge cases covered: N / N
- ❌ Missing coverage: [list or "none"]

## Justifications for FRs without a dedicated TC

- **FR-NNN**: <one sentence why no standalone TC is needed, and which TC implicitly covers it>
````

**Any ❌ MISSING row must be resolved before advancing.** Either:
- Add the missing test case (preferred), OR
- Write a justification explaining which existing TC covers it implicitly (e.g. static labels,
  NFR enforcement, counted via smoke test).

Do NOT advance to the next pipeline phase while `tc-coverage.md` has unresolved ❌ rows.
