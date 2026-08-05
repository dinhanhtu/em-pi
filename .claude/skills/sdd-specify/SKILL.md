---
name: sdd-specify
description: Generate feature specification with user stories and acceptance criteria
---

Create a feature specification following the SDD pipeline.

> **Prerequisite:** `/skill:sdd-clarify` must pass before authoring the spec. If `specs/{slug}/clarifications.md` has unresolved items, stop and resolve them first.

## Instructions

1. Search for related existing specs and project context
2. Read `specs/constitution.md` for PROJ code and principles
3. Run `em template spec` to read the spec template
4. Check for existing specs in `specs/` for patterns to follow

## Feature to specify

$ARGUMENTS

## What to produce

Write `specs/<slug>/spec.md` with:

- **User Stories** with priorities (P1/P2/P3), acceptance scenarios (Given/When/Then)
- **Feature Code** in front matter (short uppercase token, e.g. `AUTH`)
- **Functional Requirements** (`{PROJ}-{FEAT}-FR-NNN`) — specific, testable
- **Key Entities** if the feature involves data
- **Edge Cases** — boundary conditions and error scenarios
- **Non-Functional Requirements** — performance, security, reliability, scalability, maintainability, data integrity, observability
- **Success Criteria** — measurable metrics
- **Assumptions** — scope boundaries and dependencies

## NFR section (required)

```markdown
## Non-Functional Requirements

| Category | Requirement | Priority |
|---|---|---|
| Performance | P95 response ≤ 200ms under 100 RPS | P1 |
| Security | All inputs validated at API boundary; no PII in logs | P1 |
| Reliability | Graceful degradation if external service unavailable | P2 |
| Maintainability | New module ≤ 200 lines; no new cross-cutting deps | P2 |
| … | … | … |
```

## Rules

- **Extract from visuals but never assume** — mark `[NEEDS CLARIFICATION: I see X — please confirm]` for every behavioral detail from images/Figma/HTML.
- Number the slug: compute next available prefix, zero-pad to 3 digits.
- Every user story must have at least 2 acceptance scenarios.
- After writing, stamp metadata: `em stamp specs/{slug}/spec.md --model <model-id>`
- Save to `specs/{slug}/spec.md`

▶ Next: `/skill:sdd-plan <slug>`
