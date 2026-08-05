---
name: sdd-review
description: Run security and quality review on changed files
---

Review staged or recent changes against the SDD spec and constitution.

## Instructions

Read the current diff:

```bash
git diff HEAD
git log --oneline -8
```

If a feature slug was given, also read `specs/{slug}/spec.md` and `specs/{slug}/plan.md` to compare implementation against intent.

## Feature / slug

$ARGUMENTS

## Review dimensions

1. **Correctness** — bugs, edge cases, off-by-one errors, null safety
2. **Security** — secrets in code, injection vectors, unsafe operations, missing auth
3. **Spec alignment** — does the implementation match the spec's acceptance criteria and contracts?
4. **Style** — consistency with surrounding code patterns and project conventions
5. **Test coverage** — are changed behaviors covered by tests? Missing edge-case tests?
6. **Scope creep** — changes outside the stated task or feature boundary

## Output format

```
### Must-fix
- [file:line] Issue description — why it matters

### Should-fix
- [file:line] Issue description

### Nits
- [file:line] Minor suggestion

### Spec alignment
- ✅ US-001: acceptance criteria met
- ❌ US-002: "Given X, when Y, then Z" — not observed in diff
```

If everything looks good, say so explicitly.

## Rules

- Reference specific file:line for every finding
- Distinguish must-fix (blocks merge) from should-fix (next PR) from nits
- Flag any `[NEEDS CLARIFICATION]` markers left in the spec that made it into implementation
