# Brief Structure — Reference Detail

## Section 1 — Step 3 Section-Type Table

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

## Section 2 — Step 4 Five-Question Framework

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

## Section 3 — Step 5 Failure-Mode Groupings

Examples of failure-mode groupings (domain-agnostic):
- **Wrong data source** — using one source where another is required
- **Boundary and edge cases** — divide-by-zero, empty sets, early-period artifacts,
  overflow, null handling
- **State and ordering violations** — acting on data in the wrong state, processing out
  of sequence, ignoring locks or approval gates
- **Actor / permission confusion** — applying the wrong role's view or capability
- **Mixing incompatible modes** — applying a rule for one contract type, product type,
  or configuration variant to another

## Section 4 — Trigger Phrases

- "explain the business logic" / "what does this mean" / "translate the SRS"
- "I don't understand this rule/formula/workflow"
- "what's the business context" / "domain explanation" / "developer brief"
- "what does [concept/metric/rule] mean" / "why does [FR/section] exist"
- When an SRS is in a foreign language and a developer needs to implement from it
- After `/sdd-intake` passes, before `/sdd-clarify`, when the domain is unfamiliar

## Section 5 — Pipeline Position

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
