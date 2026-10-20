Write `docs/input/clarity-report.md`:

```markdown
# Clarity Report: <Project Name>

**Status:** NOT READY — <N>/14 dimensions insufficient
**Assessed:** <date>
**Documents reviewed:** <list>

## Readiness Scorecard

| Dimension | Score | Notes |
|---|---|---|
| Actors & Roles | ✅/⚠️/❌ | <brief note> |
| Discrete Features | ✅/⚠️/❌ | <brief note> |
| Acceptance Criteria | ✅/⚠️/❌ | <brief note> |
| Data Model | ✅/⚠️/❌ | <brief note> |
| Integrations | ✅/⚠️/❌ | <brief note> |
| Scope Boundary | ✅/⚠️/❌ | <brief note> |
| Tech Constraints | ✅/⚠️/❌ | <brief note> |

## What We Need

### <Dimension Name> (❌ Missing)

**Gap:** <what's missing, referencing specific sections of the doc>

**Questions:**
1. <specific question>
2. <specific question>

**Example of a good answer:**
> <show what a sufficient answer looks like — a concrete example using their domain>
> e.g. "When an Instructor submits a page for review: Given the page has all required blocks filled,
> When Instructor clicks 'Submit for Review', Then status changes to 'Pending Review' and the
> Instructional Designer receives a notification within 30 seconds."

### <Next Dimension> (⚠️ Partial)

**Gap:** <what's incomplete>

**Questions:**
1. <specific question>

**Example of a good answer:**
> <concrete example in their domain>

---

## What's Already Good

<Brief acknowledgment of dimensions that passed — shows you read the doc>

## Next Steps

1. Answer the questions above (edit this file or provide answers separately)
2. Update the source document(s) in `docs/input/`
3. Re-run `/sdd-intake` to confirm readiness
```

Report to user:
```
❌ INTAKE: NOT READY — <N>/7 dimensions need clarification (<M> questions total)
   Clarity Report written to: docs/input/clarity-report.md
   Critical gaps: <list the ❌ dimensions>

   Share the report with your stakeholder — it includes example answers
   to show them what "enough detail" looks like.

▶ After answers received: update docs/input/, then re-run /sdd-intake
```
