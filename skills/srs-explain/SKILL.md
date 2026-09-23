---
name: srs-explain
description: Translate a dense or domain-heavy SRS into a Developer Context Brief — plain-language explanations of every business rule, formula, and metric with worked examples, PMO intent, and implementation guardrails. Use when a developer needs domain context: "explain the business logic", "what does this metric mean", "translate the SRS", or when the SRS is in a foreign language. Produces bilingual glossary, formula reference card, and pain-point guardrails.
tags: [srs, ba, requirements, explain, business-logic, formulas, developer-brief]
---

# SRS Explain — Developer Context Brief

Reads a raw SRS (any language, any format) and produces a **Developer Context Brief** — a
structured document that gives developers the PMO/BA mental model they need to implement
correctly, without reading the full SRS themselves.

The brief is not a spec. It does not contain user stories, FRs, ACs, or task estimates. It
is a domain reading aid — the missing layer between "here is the SRS" and "I know how to
build this correctly". It can run at any point in the pipeline, including mid-implementation.

## Input

`$ARGUMENTS` — one of:
- A path to an SRS file (`.md`, `.docx`, `.pdf`)
- A feature slug (resolves to `docs/input/<slug>/` or `specs/<slug>/`)
- A topic or metric name (e.g. `"billable efficiency"`, `"EVM"`, `"FR-11"`)
- Empty — scans `docs/input/` in CWD and asks which document to explain

## Output

`specs/<slug>/developer-brief.md` — always written, never just printed.

## WORKFLOW

### Step 1 — Locate and Map the SRS

```bash
em doc map docs/input/<ticket>
```

Read `_map.md`. Identify the language, section structure, and any existing extracted
artifacts (prior review summaries, formula sheets, gap analyses). Use section map line
ranges throughout — never load the full SRS at once.

### Step 2 — Understand the Domain

Before writing anything, read three things:

1. **Background / Context / Pain Points section** — what real-world problems this system
   solves. These are the source of every implementation guardrail.
2. **Definitions / Glossary section** — terminology that differs from common usage.
3. **Formula table or FR groups** — the full set of calculations and their dependencies.

### Step 3 — Design the Brief Structure

The output structure is **not fixed**. Choose the structure that best fits this SRS:

**Guiding principles** (not a template):
- Open with a mental model narrative, not a glossary. The reader must understand *what
  this system is for* before they can understand any individual metric.
- Order by **dependency**, not by FR number or SRS section. Primitive inputs come before
  derived metrics. Derived metrics come before composite indices. Forecasts come last.
- Embed examples inline with each metric definition — not in a separate section. A
  developer reads a metric once; the example must be right there.
- Concentrate guardrails. Implementation mistakes cluster around a small set of failure
  modes (wrong data source, wrong denominator, mixed Actual/Forecast, wrong contract-type
  branch). Collect them in one scannable section rather than scattered footnotes.
- Demote vocabulary. A glossary is reference material — put it at the end or as an
  appendix. Forcing a reader through 30 terms before they understand the system is the
  wrong order.
- Surface ambiguity explicitly. Open decisions that affect the implementation are not
  footnotes — they are blockers. Name them, state their impact, recommend a default.

**Sections to consider** (use what fits, skip what doesn't):

```
§ Mental Model         — 3–5 sentence narrative: what it measures, who reads it, what healthy looks like
§ Data Sources         — where data comes from; Actual vs Forecast/Booking separation rule
§ Metric Layers        — metrics in dependency order, each with formula + example + source + gotcha
§ Guardrails           — concentrated list: data-source violations, denominator traps, locking rules
§ Health Thresholds    — RAG table if the SRS defines one
§ Open Decisions       — unresolved items with implementation impact and recommended defaults
§ Glossary             — domain vocabulary as appendix/reference, not introduction
```

Additional sections that may be warranted:
- **Data Flow Diagram** (ASCII) — when many metrics feed into each other, a dependency
  graph lets developers see blast radius: "if Timesheet data is wrong, these N metrics fail"
- **Contract-Type Matrix** — when the SRS has parallel T&M and Fixed-Price formulas that
  are easy to conflate
- **Integration Points** — when upstream data sources (Jira sync, Timesheet API, HR calendar)
  have trust rules or sync-lag implications that affect correctness
- **Acceptance Scenario Walkthrough** — when the SRS has acceptance criteria, trace each
  one through the formulas so developers can verify their implementation against it

Drop any section that adds no value for this SRS. Add sections not listed here when the
domain warrants it.

### Step 4 — Write Each Metric

Every metric entry must answer four questions, all inline:

**What does this number tell the business?** — one sentence, no formula yet.

**How is it calculated?** — formula in both symbolic and plain-English form:
```
GM% = Margin $ ÷ Revenue
    = (Revenue − Actual Cost) ÷ Revenue
```

**Worked example** — concrete numbers, not variables:
```
100 billable hours × $50 Bill Rate = $5,000 Revenue
100 hours × $30 Cost Rate         = $3,000 AC
Margin = $5,000 − $3,000 = $2,000 → GM% = 40%  ✅ Green (≥30%)
```

**The one thing to get wrong** — the single most common implementation mistake for this
metric. One sentence: what the wrong implementation looks like and why it matters.

Worked examples must use the SRS's own acceptance scenarios wherever they exist — they are
already the canonical correct answer. Do not invent new numbers when the SRS has them.

### Step 5 — Guardrails Section

After all metrics are explained, write a concentrated **Guardrails** section. Group by
failure mode, not by metric:

**Data source violations** — using Booking/Allocation where Timesheet Actual is required;
using BillRate where CostRate is required; using SOW Value where Cost Budget is required.

**Denominator traps** — every ratio that can divide by zero or inflate to >300% in early
periods. State the guard rule (show N/A, require minimum N periods, etc.) and whether it
is configurable.

**Actual vs Forecast boundary** — which metrics are strictly Actual-only, which are
strictly Forecast-only, which combine both and how. Any engine that mixes them is a bug.

**State and locking rules** — closed periods, approval gates, audit trail requirements,
fields that cannot be edited without elevated permission.

**Contract-type branching** — formulas that differ between T&M and Fixed-Price and what
happens if the wrong branch is applied to a mixed portfolio.

### Step 6 — Open Decisions

Read Appendix C or equivalent. For each unresolved item:
- State the decision in plain terms
- State the concrete implementation impact (schema change? formula change? config field?)
- Recommend a safe default to proceed with, and flag that it needs PMO confirmation

Format as a table:
```
| # | Decision | Implementation impact | Safe default to proceed |
```

### Step 7 — Write the File

Write `specs/<slug>/developer-brief.md`. Header:
```
<!-- srs-explain: source=<SRS file> sha256=<hash> reviewed=<date> -->
# Developer Context Brief — <Feature Name>
```

The SHA-256 hash of the source SRS file(s) enables idempotency: on re-run, compare the
current hash — if unchanged, skip the write and report "brief is current".

Report to user:
```
✅ Developer Context Brief → specs/<slug>/developer-brief.md

  Metrics explained:   <N> (with worked examples)
  Guardrails:          <N> failure modes documented
  Open decisions:      <N> (see §Open Decisions)
  Source language:     <language>

Key guardrail: <one sentence — the single most critical implementation constraint>
▶ Next: /sdd-clarify <slug>
```

## RULES

- **Dependency order, not SRS order.** Primitive inputs before derived metrics; derived
  before composite. Never explain Yield before explaining Billable Utilization.

- **Worked examples are mandatory for every formula.** One concrete numeric example
  per metric, inline. No exceptions. Prefer the SRS's own acceptance scenarios.

- **Pain points are guardrails.** Every business pain point in the SRS maps to an
  implementation constraint: "if you implement X incorrectly, pain point N comes back."
  Source guardrails from pain points, not from FR descriptions.

- **Separate Actual from Forecast at every level.** Label every metric's data source
  explicitly. The Forecast Engine section must show exactly which half of each metric is
  Actual and which is Forecast — mixing them silently is the most common bug class in
  financial/resource systems.

- **Do not collapse T&M and Fixed-Price formulas.** If the SRS has parallel branches,
  explain both. Merged formulas produce wrong results on mixed-contract portfolios.

- **Do not present unconfirmed thresholds as definitive.** If the SRS marks RAG values
  as "illustrative" or "pending PMO confirmation", quote that status. Do not round them.

- **Plain English output regardless of SRS language.** Where the original language adds
  precision, include both (e.g. Vietnamese term + English translation). Never output
  only the original language.

- **Do not write the spec.** No user stories, FRs, ACs, or task estimates. Those come
  from `sdd-specify` and `sdd-tasks`.

- **Idempotent.** If `developer-brief.md` exists and the source SRS SHA-256 has not
  changed, report "brief is current" and exit without rewriting.

- **Structure is a judgment call.** The sections above are guidance, not a template.
  The right structure is the one a developer unfamiliar with the domain can read
  top-to-bottom and come away with a correct mental model. If a section adds no value
  for this SRS, drop it. If the domain needs a section not listed, add it.

## Trigger phrases

- "explain the business logic" / "what does this metric mean"
- "I don't understand the formula" / "translate the SRS"
- "what's the business context" / "PMO logic" / "domain explanation"
- "developer brief" / "context brief" / "business glossary"
- "what does [metric] measure" / "why does [FR] exist"
- When an SRS is in a foreign language and the developer needs to implement from it
- After `/sdd-intake` passes and before `/sdd-clarify`, when the domain is unfamiliar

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

Non-blocking — does not gate any other phase. Can also run mid-implementation when a
developer hits a metric or rule they do not understand.
