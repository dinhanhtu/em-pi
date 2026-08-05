---
name: sdd-clarify
description: Pre-spec clarification gate — extract every unclear requirement, unconfirmed visual observation, and open decision into clarifications.md. Blocks the pipeline until every item has a written answer.
---

# SDD Clarify — Pre-Spec Decision Gate

Runs **after** `/skill:sdd-intake` and **before** `/skill:sdd-specify`.

Reads every available input — SRS docs, written requirements, images, HTML mockups, Figma exports, prototypes — and extracts all items that need a human decision or written confirmation. Blocks the pipeline until every item is resolved.

**Never assume. Never infer. Surface everything and wait.**

## Input

`$ARGUMENTS` — feature slug, path, or empty (scans `docs/input/` and `specs/{slug}/`).

## WORKFLOW

### Step 1 — Collect Inputs

```bash
find docs/input -type f \( -name "*.md" -o -name "*.txt" -o -name "*.html" -o -name "*.png" \) | sort
find specs/{slug} -name "*.md" -o -name "*.html" -o -name "*.png" 2>/dev/null
```

Read markdown/text directly. Read HTML as text. Read PNG/JPG multimodally.

### Step 2 — Extract Clarification Items

Four categories:

**A — Visual Observations** (images/HTML/Figma): any behavioral detail only visible, not written.
- Format: `[VIS-NNN] I see <X> in the <component>. Is this the intended behavior? If so, please confirm in writing.`

**B — Open Architecture Decisions**: tech choices with multiple valid options.
- Format: `[ARCH-NNN] <decision> — Options: A (<trade-off>), B (<trade-off>). Which do you prefer?`

**C — Ambiguous Requirements**: "should", "may", passive voice without actor, unbounded scope.
- Format: `[REQ-NNN] "<quote>" — Who performs this action? Under what conditions? What is the expected outcome?`

**D — Missing Information**: gaps that make a user story untestable.
- Format: `[GAP-NNN] <user story> has no acceptance criteria for <scenario>. What should happen when <edge case>?`

### Step 3 — Write or Update clarifications.md

Write `specs/{slug}/clarifications.md`:

```markdown
# Clarifications — {slug}

Status: PENDING ({N} items)

## Unresolved

| ID | Category | Item | Answer |
|----|----------|------|--------|
| VIS-001 | Visual | I see a "Save" button — does it save immediately or require confirmation? | ⬜ |
| ARCH-001 | Architecture | Database: Postgres vs SQLite? | ⬜ |

## Resolved

(moved here when the user provides a written answer)
```

### Step 4 — Gate

- **0 unresolved items** → report `PASS` and continue to `/skill:sdd-specify`.
- **Any unresolved items** → report `BLOCKED ({N} items)` and **stop**. Present the table to the user. Do not proceed until every ⬜ has a written answer.

## Rules

- Mark every behavioral detail from a visual source as a clarification — do not assume it is correct
- One clarification per item — do not bundle multiple questions into one row
- Update `clarifications.md` in-place as items are resolved (⬜ → ✅ + written answer)

▶ On PASS: `/skill:sdd-specify <slug>`
