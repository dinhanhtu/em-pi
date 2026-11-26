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

> **Input document quality standard:** SRS docs must be specific, named-actor, measurable, and free of open questions before this gate runs. Read `references/input-quality.md` for the full standard — docs failing it generate long clarification lists.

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
find docs/input -type f \( -name "*.png" -o -name "*.jpg" -o -name "*.html" -o -name "*.figma" -o -name "*.fig" \) | sort
find specs/{slug} -type f \( -name "*.png" -o -name "*.html" \) 2>/dev/null
```

For each file:
- **Markdown / TXT / SRS** → read directly
- **HTML mockup / prototype** → read as text, then render-read for visual structure
- **PNG / JPG** → read multimodally to extract visible UI states, labels, flows
- **`.fig` (Figma "Save local copy")** → never decode or preview the whole file (one `figlens` call can hold 2-6 GB). Reuse a committed screen map (e.g. `docs/input/design/FIGMA_SCREENS.md`) for node ids, else `figlens tree`/`find` (figlens MCP tools or `npx @runkids/figlens`) to list the `UFxx-xx` frames. Export only the frames this feature touches to `.figlens/exports/` and read those PNGs. The `.fig` is a snapshot: a stale copy gives stale requirements, so confirm its date with the user.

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

**Trigger scan** — read `category-c-triggers.md` for the full trigger phrase → missing decision table plus structural choices to flag.

#### Category D — Solution / Technology Decisions (not yet made)
Any choice of library, algorithm, integration, or implementation approach:
- Which library or package to use
- Which external API or service
- Which algorithm or data structure
- How to handle a specific edge case (retry strategy, fallback behavior)
- Whether to reuse an existing component or build new

#### Category E — Other (user-supplied questions)
Anything the user explicitly flags as needing an answer that does not fit categories A–D (not from scanning inputs):
- A business rule not in any document that the user knows is undecided
- A policy question that depends on a stakeholder conversation
- A constraint that was mentioned verbally but never written down

### Step 3 — Score & Decide Output Mode

- **0 items** → all clear, write a brief PASS report and proceed to `/sdd-specify`
- **1–3 items** → ask directly in response, no file needed
- **4+ items** → write `specs/{slug}/clarifications.md`

### Step 4a — All Clear (0 items)

Read `references/report-formats.md` §3 for the ✅ CLARIFY PASSED format.

### Step 4b — Lightweight (1–3 items)

Ask questions directly without writing a file. Read `references/report-formats.md` §1 for the ⚠️ format with [A]/[B]/[C]/[E] question blocks.

### Step 4c — Full Clarifications Document (4+ items)

Write `specs/{slug}/clarifications.md` — read `clarifications-template.md` for the full document template and worked examples.

### Step 5 — Re-run Check (when clarifications.md already exists)

When `clarifications.md` exists, check resolution status:

1. Count rows with ⬜ (unresolved)
2. Count rows with ✅ or ❌ (resolved)
3. If any ⬜ remain → report which items are still open, block pipeline
4. If all resolved → write `clarifications-resolved.md` as audit trail, then issue PASS. Read `references/report-formats.md` §2 for the ✅ CLARIFY PASSED format.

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
