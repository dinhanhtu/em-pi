---
name: srs-explain
description: Translate a dense or domain-heavy SRS into a Developer Context Brief — plain-language explanations of every business rule, formula, and metric with worked examples, domain intent, and implementation guardrails. Use when a developer needs domain context: "explain the business logic", "what does this mean", "translate the SRS", or when the SRS is in a foreign language. Works for any domain. Output structure adapts to the SRS.
tags: [srs, ba, requirements, explain, business-logic, developer-brief]
---

# SRS Explain — Developer Context Brief

Reads a raw SRS (any domain, any language, any format) and produces a **Developer Context
Brief** — a document that gives developers the business/domain mental model they need to
implement correctly, without reading the full SRS themselves.

The brief is not a spec. It does not contain user stories, FRs, ACs, or task estimates.
It is a domain reading aid — the missing layer between "here is the SRS" and "I know what
this system is actually supposed to do and why." It can run at any point in the pipeline.

## Input

`$ARGUMENTS` — one of:
- A path to an SRS file (`.md`, `.docx`, `.pdf`, `.xlsx`, etc.)
- A feature slug (resolves to `docs/input/<slug>/` or `specs/<slug>/`)
- A section, topic, or concept name to focus on
- Empty — scans `docs/input/` in CWD and asks which document to explain

## Output

`specs/<slug>/developer-brief.md` — always written, never just printed.

## WORKFLOW

### Step 1 — Locate and Map the SRS

```bash
em doc map docs/input/<ticket>
```

Read `_map.md`. Identify:
- The source language and whether translation is needed
- The domain (what kind of system this is)
- The section structure — what kind of content is present: rules, formulas, workflows,
  state machines, roles, constraints, integrations, data models, or a mix
- Any existing extracted artifacts (prior reviews, formula sheets, gap analyses, diagrams)

Never read the full SRS at once. Use the section map line ranges throughout.

### Step 2 — Understand the Domain

Before writing anything, read to understand:

1. **Why this system exists** — the background, problem statement, or pain points section.
   These are the source of every implementation guardrail.
2. **What concepts are central** — the entities, rules, calculations, workflows, or states
   that the entire system revolves around.
3. **What terminology is domain-specific** — terms that differ from common usage, acronyms,
   terms that are easy to confuse with each other.

### Step 3 — Design the Brief Structure

The output structure is a **judgment call** — no fixed template.

**Core question:** What does a developer unfamiliar with this domain need to read, in
what order, to build a correct mental model from scratch?

**Structural principles:**
- Open with narrative context — what the system is for, not a vocabulary list
- Order content by how understanding builds: foundational concepts before derived ones,
  simple rules before complex ones, inputs before outputs
- Embed examples inline with each concept — not in a separate section
- Concentrate failure modes — if implementation mistakes cluster around patterns, collect
  them rather than scattering them
- Put reference material (glossary, lookup tables, formula index) at the end — it serves
  readers who already understand, not first-time readers

See `references/brief-structure.md` for the full section-type table (which sections fit which SRS content, with "use when" criteria).

### Step 4 — Write Each Concept, Rule, or Formula

For every significant item, answer five questions inline. Read `references/brief-structure.md` for the full five-question framework (what/why/how/example/mistake) with examples and judgment rules.

Not every item needs all five. A simple lookup rule may need only a definition and an
example. A complex multi-input formula needs all five. Use judgment.

### Step 5 — Guardrails (when applicable)

When the domain has concentrated failure modes, write a Guardrails section. Read `references/brief-structure.md` for failure-mode grouping examples.

Only write this section if it adds value beyond what's already inline. Skip it when the
SRS has no concentrated failure patterns.

### Step 6 — Open Decisions

Read any appendix or section listing open questions, unresolved items, or decisions pending stakeholder confirmation.

Format:
```
| # | Decision | What to assume if you implement now | Recommended default |
```

### Step 7 — Write the File

Write `specs/<slug>/developer-brief.md`. Always include this header comment:

```
<!-- srs-explain: source=<SRS file(s)> sha256=<hash> reviewed=<date> -->
```

The SHA-256 enables idempotency: if unchanged, report "brief is current" and exit without rewriting.

Structure the document using the sections chosen in Step 3. No required order beyond:
narrative context first, reference material (glossary) last.

Report to user:
```
✅ Developer Context Brief → specs/<slug>/developer-brief.md

  Domain:      <what kind of system this is>
  Source:      <file(s)>, <language>
  Sections:    <list of sections written>
  Open items:  <N> decisions still unresolved (see §Open Decisions)

Key insight: <one sentence — the single most important thing a developer must understand>
▶ Next: /sdd-clarify <slug>
```

## RULES

- **No fixed template.** The output structure is chosen per-SRS based on what kind of
  content is present and what order a new reader needs to encounter it. A workflow-heavy
  SRS and a formula-heavy SRS produce completely different briefs.
- **Narrative before vocabulary.** A reader must understand what the system is for before
  they can understand any specific term. Never open with a glossary.
- **Dependency order.** Foundational concepts before derived ones. If concept B depends
  on concept A, explain A first — regardless of where each appears in the SRS.
- **Worked examples are mandatory for every formula or non-obvious rule.** One concrete
  example per item, inline. No exceptions. Abstract descriptions alone are insufficient.
  Prefer the SRS's own acceptance scenarios where they exist.
- **Why before what.** Every rule and formula must be preceded by the business reason it
  exists. The why is the implementation constraint — it tells the developer what happens
  when the rule is broken, not just what the rule says.
- **Plain English output regardless of SRS language.** Where the original language adds
  precision, include both. Never output only the source language.
- **Do not invent thresholds or policies.** If the SRS marks a value as provisional,
  illustrative, or pending confirmation, quote that status. Do not present it as definitive.
- **Do not write the spec.** No user stories, FRs, ACs, or task estimates.
- **Idempotent.** If `developer-brief.md` exists and the source SHA-256 is unchanged,
  report "brief is current" and exit.

## Trigger phrases & Pipeline position
See `references/brief-structure.md`.
