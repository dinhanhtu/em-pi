# Clarifications — Response Templates

Referenced from `.claude/skills/sdd-clarify/SKILL.md` Steps 4b and 4c.

---

## Step 4b — Lightweight Response Format (1–3 items)

Ask directly in the chat response (no file written):

```
⚠️ CLARIFY: {N} item(s) need confirmation before spec can be written

[A] Visual observation from {source}:
    I see: {what you observe}
    I would interpret this as: {behavioral rule}
    → Is this correct? If not, what is the correct behavior?

[B] Ambiguous requirement in {source}, section {X}:
    The text says: "{quote}"
    This could mean: (1) {interpretation A} or (2) {interpretation B}
    → Which is correct?

[C] Architecture decision not found in inputs:
    {decision that needs to be made}
    → What is the chosen approach?

[E] Other — {describe the question or undecided item}:
    → Your answer:

Once answered, re-run /sdd-clarify or proceed directly to /sdd-specify with answers in hand.
```

---

## Step 4c — Full Clarifications File Template (4+ items)

Write `specs/{slug}/clarifications.md` using this template:

```markdown
# Clarifications — {Feature Name}

**Status:** OPEN — {N} items need resolution before spec can be written
**Generated:** {date}
**Sources reviewed:** {list of files}

---

## How to use this file

For each item below:
- Read "I observe / I read / Decision needed"
- Provide your answer in the **Your answer** field
- Change status from ⬜ to ✅ (confirmed as-is) or ❌ (corrected — see your answer)
- When all items are resolved, re-run `/sdd-clarify` or proceed to `/sdd-specify`

---

## A — Visual Observations

Items observed in images, HTML, Figma, or prototypes that have not been confirmed in writing.

| # | Source | I observe | I would interpret this as | Your answer | Status |
|---|--------|-----------|--------------------------|-------------|--------|
| A-1 | {file, element} | {what is visible} | {behavioral rule derived} | | ⬜ |
| A-2 | ... | ... | ... | | ⬜ |

---

## B — Ambiguous Requirements

Statements in written docs that are unclear, vague, or have more than one valid reading.

| # | Source | The text says | Possible interpretations | Your answer | Status |
|---|--------|---------------|--------------------------|-------------|--------|
| B-1 | {file, section} | "{exact quote}" | (1) {A} / (2) {B} | | ⬜ |
| B-2 | ... | ... | ... | | ⬜ |

---

## C — Architecture Decisions

Structural choices that affect system design and have not been decided in any input.

| # | Decision needed | Options | Recommendation | Your answer | Status |
|---|----------------|---------|----------------|-------------|--------|
| C-1 | {what needs to be decided} | {option A / option B} | {which I'd recommend and why} | | ⬜ |
| C-2 | ... | ... | ... | | ⬜ |

---

## D — Solution / Technology Decisions

Implementation choices not yet resolved in the inputs.

| # | Decision needed | Options | Recommendation | Your answer | Status |
|---|----------------|---------|----------------|-------------|--------|
| D-1 | {what needs to be decided} | {option A / option B} | {which I'd recommend and why} | | ⬜ |
| D-2 | ... | ... | ... | | ⬜ |

---

## E — Other

Questions or undecided items added by the user that do not fit categories A–D.

| # | Question / item | Context | Your answer | Status |
|---|----------------|---------|-------------|--------|
| E-1 | {the question or undecided item} | {where it came from or why it matters} | | ⬜ |

---

## Resolved Items

Move confirmed/corrected rows here once answered — keeps the open table short.

| # | Item | Resolution |
|---|------|------------|
```

## Step 4c — Report Message

After writing the file, report to the user:

```
📋 CLARIFY: {N} items need resolution before spec authoring

   clarifications.md written to: specs/{slug}/clarifications.md

   Categories:
     A — Visual observations:        {n} items
     B — Ambiguous requirements:     {n} items
     C — Architecture decisions:     {n} items
     D — Solution/tech decisions:    {n} items
     E — Other (user-supplied):      {n} items

   Review the file, fill in "Your answer" for each row, change ⬜ to ✅/❌.
   Then re-run /sdd-clarify to verify all items are resolved.

▶ After all resolved: /sdd-specify {slug}
```
