---
name: sdd-clarify
description: Pre-spec clarification gate — extract every unclear requirement, unconfirmed visual observation, and open decision from all inputs (SRS, docs, images, HTML, Figma, prototypes) into a single structured clarifications.md. Blocks the pipeline until every item has a written answer.
tags: [sdd, clarify, gate, requirements, decisions]
---

# SDD Clarify — Pre-Spec Decision & Confirmation Gate

Runs **after** `/sdd-intake` (readiness) and **before** `/sdd-specify` (authoring).

Reads every available input — SRS docs, written requirements, images, HTML mockups, Figma exports,
prototypes — and extracts all items that cannot be implemented without a human decision or written
confirmation. Produces a single `clarifications.md` that the user reviews in one pass. The pipeline
is blocked until every item is resolved.

**Never assume. Never infer. Surface everything and wait.**

> **Input document quality standard:**
> SRS and requirement docs should be written specifically and completely before this gate runs.
> - State exact behavior, not general intent ("clicking Save writes the record immediately" not "Save should work as expected")
> - Name exact actors, roles, and data ("the project owner" not "the user")
> - Use measurable targets ("response under 200ms" not "fast")
> - Avoid "should", "may", "can" unless optionality is intentional
> - Avoid passive voice without a named actor ("entries are shown" → "shown to whom?")
> - Do not leave open questions in the document — resolve them before writing the SRS
>
> Docs that do not meet this standard will generate a long clarifications list. Fix the doc instead.

## Input

`$ARGUMENTS` — feature slug, path, or empty (scans `docs/input/` and `specs/{slug}/` in CWD).

## WORKFLOW

### Step 1 — Collect All Inputs

Gather every available source for the feature:

```bash
# Written documents
find docs/input -type f \( -name "*.md" -o -name "*.txt" \) | sort
find specs/{slug} -name "spec.md" -o -name "*.md" 2>/dev/null

# Visual / prototype inputs
find docs/input -type f \( -name "*.png" -o -name "*.jpg" -o -name "*.html" -o -name "*.figma" \) | sort
find specs/{slug} -type f \( -name "*.png" -o -name "*.html" \) 2>/dev/null
```

For each file:
- **Markdown / TXT / SRS** → read directly
- **HTML mockup / prototype** → read as text, then render-read for visual structure
- **PNG / JPG / Figma** → read multimodally to extract visible UI states, labels, flows

### Reading large input documents

Input SRS and requirement docs routinely exceed 1 000 lines. They are too large to read whole, and `cat` is blocked above 500 lines. Never infer requirements from a partial read.

1. Build or refresh the section map — deterministic, no model cost, safe to re-run:

   ```bash
   em doc map docs/input/<ticket>
   ```

   This converts every `.docx`, `.pdf`, `.pptx` and `.xlsx` to a sibling `.md` (hand-written siblings are adopted, never overwritten) and writes `docs/input/<ticket>/_map.md`.

2. Read `_map.md`. It lists every section of every document with its exact line range.

3. Read only the ranges this phase needs:

   ```bash
   head -n <end> <file> | tail -n +<start>
   ```

4. `search_project` cites the same `path:start-end` ranges — fetch a cited range the same way.

Never load a whole input document when the map can point at the sections you need.

**Note:** `.html` prototypes and mockups are also chunked by section and citable by line range via the same `path:start-end` notation. When extracting visual observations into Category A items, always quote the prototype location as `file:start-end` rather than referencing "the prototype" or "the interface" vaguely.

### Step 2 — Extract Items Needing Clarification

Scan all inputs for items in these four categories:

#### Category A — Visual Observations (images, HTML, Figma, prototypes)
Any behavioral detail that is only visible (not written). For each:
- What element/screen it appears in
- What you observe
- What behavioral rule you would derive from it if you had to guess

#### Category B — Ambiguous Requirements (SRS, docs, written specs)
Any written statement that is vague, contradictory, or could be interpreted in more than one way.
Patterns to flag:
- "all X" — all of whose X? (e.g. "all projects", "all members")
- "the user" — which user role?
- "appropriate permissions" — which permissions exactly?
- "fast / efficient / scalable" — what is the measurable target?
- "should / may / can" — is this required or optional?
- Passive voice with no actor ("entries are shown" — shown to whom?)
- Conflicting statements between sections

#### Category C — Architecture Decisions (not yet made)

Any structural choice that affects how the system is built and has not been decided in the inputs.

**Trigger scan — BA/PM tickets omit architecture by default. Flag a C item whenever you see:**

| Trigger phrase / concept | Missing decision |
|---|---|
| "persists", "saves", "remembers", "after refresh" | Storage: new table, existing table, user-prefs store, or client-side? |
| "config", "settings", "preferences", "toggle" | Ownership: per-user / per-project / per-role? Primary key? |
| "export", "download", "generate file" | Format? Sync or async? Server-stored or streamed? |
| "notification", "remind", "alert" | Channel (push/email/in-app)? Trigger? Payload? |
| "real-time", "live update", "sync" | Protocol (WebSocket/SSE/polling)? Who initiates? |
| "search", "filter", "autocomplete" | Server-side or client-side? Which index/query strategy? |
| "permission", "role", "access control" | Permission model? Who grants/revokes? Where enforced? |
| "integration", "external API" | External auth method? Rate-limit handling? Error fallback? |
| "badge", "counter", "status indicator" | Derived live, cached, or stored column? |
| "multi-select", "bulk action" | Selection scope: current page only, or all pages matching filters? |

Other structural choices to flag:
- API design: REST vs event-based? paginated vs streaming?
- Ownership: which service owns this data?
- Sync vs async processing
- Cache strategy
- Error handling contract (status codes, payloads)

For every Category C item, include a **Recommendation** column — suggest the option you'd choose
and why. The developer confirms or overrides; they should not have to design from scratch.

**Example:**
```
C-1 | Storage for project config | (a) new table user_dashboard_config — recommended;
                                     (b) user-preferences table if it exists;
                                     (c) localStorage | (a) new table … | ⬜ |
```

#### Category D — Solution / Technology Decisions (not yet made)
Any choice of library, algorithm, integration, or implementation approach:
- Which library or package to use
- Which external API or service
- Which algorithm or data structure
- How to handle a specific edge case (retry strategy, fallback behavior)
- Whether to reuse an existing component or build new

#### Category E — Other (user-supplied questions)
Anything the user explicitly flags as needing an answer before spec can be written, but does not fit
categories A–D. These come from the user, not from scanning the inputs. Examples:
- A business rule not in any document that the user knows is undecided
- A policy question that depends on a stakeholder conversation
- A constraint that was mentioned verbally but never written down

Use this category when the user adds their own item to the clarifications list.

### Step 3 — Score & Decide Output Mode

Count total unresolved items across all categories:

- **0 items** → all clear, write a brief PASS report and proceed to `/sdd-specify`
- **1–3 items** → ask directly in response, no file needed
- **4+ items** → write `specs/{slug}/clarifications.md`

### Step 4a — All Clear (0 items)

```
✅ CLARIFY PASSED — no open decisions or unconfirmed observations
   All inputs are sufficiently clear to proceed to spec authoring.
▶ Next: /sdd-specify {slug}
```

### Step 4b — Lightweight (1–3 items)

Ask directly without writing a file:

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

### Step 4c — Full Clarifications Document (4+ items)

Write `specs/{slug}/clarifications.md`:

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

Report to user:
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

### Step 5 — Re-run Check (when clarifications.md already exists)

When `clarifications.md` exists, check resolution status:

1. Count rows with ⬜ (unresolved)
2. Count rows with ✅ or ❌ (resolved)
3. If any ⬜ remain → report which items are still open, block pipeline
4. If all resolved → write resolved answers into `clarifications-resolved.md` as the audit trail,
   then issue PASS

```
✅ CLARIFY PASSED — all {N} items resolved
   Audit trail: specs/{slug}/clarifications-resolved.md
▶ Next: /sdd-specify {slug}
   (the spec should be authored using the resolved answers as ground truth)
```

## RULES

> The `confirm_before` rules below are the canonical definitions in `.em-sdd/rules.json`.
> Categories A–D map directly to `confirm_before` types: A/B → `ask`, C/D → `recommend_ask`.

- **Never assume — surface and wait.** If something is not explicitly confirmed in writing, it goes into the clarifications table. Do not fill in an answer yourself.
- **One pass, not scattered.** All items go into one file, reviewed once. Do not add `[NEEDS CLARIFICATION]` markers inside spec drafts — the clarification happens here, before the spec is written.
- **Offer recommendations for decisions (C and D), not for confirmations (A and B).** For architecture and solution decisions, suggest the option you'd recommend and why — the user just needs to confirm or override. For visual observations and ambiguous requirements, present what you see without editorializing.
- **Quote the source exactly for B items.** Never paraphrase an ambiguous requirement — quote the original text so the user knows exactly what needs clarifying.
- **This gate does NOT write the spec** — it only extracts and reports. The spec is written by `/sdd-specify` after this gate passes.
- **Idempotent** — re-running after partial answers re-checks remaining ⬜ rows only.
- **Log resolved answers as audit trail** — once all items pass, preserve the decisions in `clarifications-resolved.md` so future developers know why things were built the way they were.
