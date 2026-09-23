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

The goal of this step is to come away with answers to: *What is this system for? What are
the 3–5 most important things a developer must understand to build it correctly?*

### Step 3 — Design the Brief Structure

The output structure is a **judgment call based on what this SRS contains**. There is no
fixed template.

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

**Common useful sections** (use what fits this SRS, skip what doesn't):

| Section | Use when |
|---|---|
| Mental Model | Always — 3–5 sentence narrative of what the system does and why |
| Domain Vocabulary | When the SRS uses terms that differ from common usage or are in another language |
| Core Concepts / Rules | When the system has foundational business rules that everything else builds on |
| Workflows / State Machines | When the domain is process-oriented (approvals, statuses, lifecycle stages) |
| Calculations / Formulas | When the domain has computed values with non-obvious derivations |
| Data & Relationships | When correct implementation depends on understanding entity relationships or data provenance |
| Roles & Permissions | When behavior differs meaningfully by actor and mistakes here cause security or UX bugs |
| Integration Points | When upstream/downstream systems impose trust rules or timing constraints that affect correctness |
| Implementation Guardrails | When there are concentrated failure modes worth calling out explicitly |
| Health Indicators / Thresholds | When the SRS defines what "good", "warning", or "bad" states look like |
| Open Decisions | When there are unresolved questions that affect implementation |
| Glossary | As appendix/reference — not introduction |

Add sections not on this list when the domain warrants them. The brief should have exactly
as many sections as are useful — no more.

### Step 4 — Write Each Concept, Rule, or Formula

For every significant item (business rule, formula, workflow step, state, constraint), answer
these questions inline — not in separate sections:

**What is it?** — one sentence, plain language. What does this value, state, or rule
represent to the business?

**Why does it exist?** — the business problem or real-world situation it addresses. If the
SRS has a pain point or background rationale, quote or paraphrase it. The *why* is the
implementation constraint — if a developer ignores it, the underlying problem comes back.

**How does it work?** — the formula, rule, condition, or process in concrete terms.
Write calculations both symbolically and in plain English:
```
example:
ProfitMargin% = (Revenue − Cost) ÷ Revenue
             = profit as a fraction of what was charged
```

**Worked example** — concrete values, not variable names. Prefer the SRS's own acceptance
scenarios or examples where they exist — they are already the canonical correct answer.
Invent examples only when the SRS has none.

**The one thing to get wrong** — the single most common or highest-impact implementation
mistake for this item. One sentence: what wrong looks like and why it matters.

Not every item needs all five. A simple lookup rule may need only a definition and an
example. A complex multi-input formula needs all five. Use judgment.

### Step 5 — Guardrails (when applicable)

If the domain has concentrated failure modes — patterns that cause bugs regardless of which
specific metric or rule is being implemented — write a dedicated Guardrails section that
groups them by failure type.

Examples of failure-mode groupings (domain-agnostic):
- **Wrong data source** — using one source where another is required
- **Boundary and edge cases** — divide-by-zero, empty sets, early-period artifacts,
  overflow, null handling
- **State and ordering violations** — acting on data in the wrong state, processing out
  of sequence, ignoring locks or approval gates
- **Actor / permission confusion** — applying the wrong role's view or capability
- **Mixing incompatible modes** — applying a rule for one contract type, product type,
  or configuration variant to another

Only write this section if it adds value beyond what's already inline. Skip it when the
SRS has no concentrated failure patterns.

### Step 6 — Open Decisions

Read any appendix or section listing open questions, unresolved items, or decisions pending
stakeholder confirmation.

For each unresolved item:
- State the decision in plain terms
- State what a developer would have to assume to proceed
- Recommend the safest default to use in the interim

Format:
```
| # | Decision | What to assume if you implement now | Recommended default |
```

### Step 7 — Write the File

Write `specs/<slug>/developer-brief.md`. Always include this header comment:

```
<!-- srs-explain: source=<SRS file(s)> sha256=<hash> reviewed=<date> -->
```

The SHA-256 of the source file enables idempotency: on re-run, if the hash is unchanged,
report "brief is current" and exit without rewriting.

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

## Trigger phrases

- "explain the business logic" / "what does this mean" / "translate the SRS"
- "I don't understand this rule/formula/workflow"
- "what's the business context" / "domain explanation" / "developer brief"
- "what does [concept/metric/rule] mean" / "why does [FR/section] exist"
- When an SRS is in a foreign language and a developer needs to implement from it
- After `/sdd-intake` passes, before `/sdd-clarify`, when the domain is unfamiliar

## Pipeline position

```
Raw SRS
  └─→ /srs-explain     ← non-blocking; run any time
  └─→ /sdd-intake      ← readiness gate + REQ inventory
  └─→ /sdd-clarify     ← resolve open decisions
  └─→ /sdd-specify     ← generate spec (user stories, FRs, ACs)
  └─→ /sdd-plan        ← technical plan
  └─→ /sdd-tasks       ← task breakdown
  └─→ /sdd-implement   ← build
  └─→ /sdd-audit       ← verify implementation matches spec
```
