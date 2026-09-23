---
name: srs-explain
description: Translate a dense or domain-heavy SRS into a Developer Context Brief — plain-language explanations of every business rule, formula, and metric with worked examples, PMO intent, and implementation guardrails. Use when a developer needs domain context: "explain the business logic", "what does this metric mean", "translate the SRS", or when the SRS is in a foreign language. Produces bilingual glossary, formula reference card, and pain-point guardrails.
tags: [srs, ba, requirements, explain, business-logic, formulas, developer-brief]
---

# SRS Explain — Developer Context Brief

Reads a raw SRS (any language, any format) and produces a **Developer Context Brief** — a
structured document that gives developers the PMO/BA mental model they need to implement
correctly, without reading the full SRS themselves.

The brief answers four questions for every metric, rule, and formula:
1. **What is it?** — plain definition, no jargon
2. **Why does it exist?** — the business pain it solves; what happens if it is wrong
3. **How is it calculated?** — formula, inputs, edge cases
4. **What does good/bad look like?** — worked numeric example, RAG thresholds if present

It is not a spec and does not replace `sdd-specify` or `sdd-clarify`. It is a reading aid
that runs **before** or **alongside** spec authoring to sharpen developer judgment.

## Input

`$ARGUMENTS` — one of:
- A path to an SRS file (`.md`, `.docx`, `.pdf`)
- A feature slug (resolves to `docs/input/<slug>/` or `specs/<slug>/`)
- A section name or FR number (e.g. `FR-11`, `Group E`, `Billable Efficiency`)
- Empty — scans `docs/input/` in CWD and asks which document to explain

## Output

`specs/<slug>/developer-brief.md` — always written, never just printed.

If the SRS covers multiple feature groups, the brief is sectioned to match.

## WORKFLOW

### Step 1 — Locate and Map the SRS

```bash
em doc map docs/input/<ticket>
```

Read `_map.md`. Identify:
- The language of the document (Vietnamese, English, mixed)
- The section structure (FR groups, formula tables, acceptance criteria)
- Any existing extracted artifacts (e.g. `Bill_Eff_Calculation.md`, review summaries)

Never read the full SRS at once. Use the section map to read only what each step needs.

### Step 2 — Identify the Domain Vocabulary

Read the Definitions/Glossary section of the SRS (usually §1.4 or similar). Extract:
- Every abbreviation and acronym with its full form and business meaning
- Terms that differ from common usage (e.g. "Billable" in this domain means invoiced to
  client, not just logged as billable)
- Terms that are easy to confuse with each other

Output: a **Bilingual Glossary** table at the top of the brief.

Format:
```
| Term / Viết tắt | Full form | Business meaning | Common mistake |
```

### Step 3 — Map Pain Points to Requirements

Read the Pain Points / Context / Background section of the SRS.

For each pain point:
- State the real-world problem in one sentence a junior developer can understand
- Identify the FR(s) that fix it
- State the implementation invariant: "if you get this wrong, the pain point returns"

This is the most important section for developers — it explains *why* each rule exists and
what happens if it is implemented incorrectly. PMO pain points are developer guard rails.

### Step 4 — Explain Each Formula Group

For each functional requirements group (or formula group if the SRS has a formula table):

#### Per metric / formula, produce:

**Plain name** (English, even if SRS is in another language)

**One-line definition** — what does this number tell the business?

**Formula** — written both as math and as plain English:
```
GM% = Margin $ ÷ Revenue
    = (Revenue − Actual Cost) ÷ Revenue
```

**Inputs** — list each input variable, its source (Timesheet? RateCard? Manual entry?),
and whether it is Actual or Forecast/Booking.

**Worked example** — use concrete numbers, not variables:
```
Project: 100 billable hours logged, Bill Rate $50, Cost Rate $30
Revenue  = 100 × $50 = $5,000
AC       = 100 × $30 = $3,000
Margin   = $5,000 − $3,000 = $2,000
GM%      = $2,000 ÷ $5,000 = 40% ✅ Green
```

**RAG thresholds** (if defined in the SRS):
```
Green ≥ 30% | Amber 20–30% | Red < 20%
```

**Implementation guardrails** — things that are easy to get wrong:
- Data source rule: "must use Actual hours from Timesheet, never Booking/Allocation"
- Denominator guard: "show N/A when denominator < configurable minimum"
- Locking rule: "closed accounting periods are read-only; overrides need audit trail"
- Confusion rule: "Cost Budget ≠ SOW Value — they are separate fields; using SOW Value
  as EVM denominator is the exact bug this feature was built to fix (Pain Point 1)"

### Step 5 — Produce the Data Flow Diagram (text)

Draw a dependency graph in plain text showing how outputs of one formula feed into another.

Example (ASCII):
```
TimesheetEntry ──→ AC (actual cost)
TimesheetEntry ──→ Billable Hours ──→ Revenue (T&M)
                                   └──→ Billable Utilization%
                                   └──→ Hours Realization% (÷ invoiced hours)

%Complete ──→ EV-Cost (× Cost Budget)
           └──→ Revenue (FP) (× SOW Value)
           └──→ Budgeted Effort Hours (× Planned Hours)

EV-Cost ──→ CPI (÷ AC)  ──→ EAC ──→ VAC
         └──→ SPI (÷ PV)

EEI = Budgeted Effort Hours ÷ Actual Hours
Yield (FP) = Billable Utilization% × EEI
```

This lets a developer see at a glance: "if Timesheet data is wrong, these N metrics are wrong."

### Step 6 — Produce the Implementation Quick Reference

A single table: every metric with its formula, data source, and the one most-common mistake.

| Metric | Formula (condensed) | Source | Common mistake |
|---|---|---|---|
| AC | Σ hours × CostRate | Timesheet × RateCard | Using BillRate instead of CostRate |
| GM% | (Rev − AC) ÷ Rev | Derived | Using SOW Value as EV denominator |
| Yield (T&M) | BillableUtil% × BillRateReal% | Derived × InvoicedHoursRecord | Dividing by Available instead of Billable |

### Step 7 — Produce the Open Decisions Summary (if Appendix C or similar exists)

List every open decision that has NOT been resolved, with its implementation impact.

Format:
```
| # | Decision | If not resolved, developer must... | Recommended default |
```

This tells developers exactly which parts of the spec are still in flux and which assumptions
they'd be making if they implemented today.

### Step 8 — Write the Brief

Write `specs/<slug>/developer-brief.md` with this structure:

```
# Developer Context Brief — <Feature Name>
Source: <SRS file(s)>   Reviewed: <date>   Language: <original language>

## Purpose — why this feature exists
<2–4 sentences: the business pain, what the system replaces, what "correct" looks like>

## Bilingual Glossary
<table from Step 2>

## Pain Points → Developer Guardrails
<table from Step 3>

## Formula Groups
<one sub-section per FR group, content from Step 4>

## Data Flow
<ASCII diagram from Step 5>

## Quick Reference Card
<table from Step 6>

## Open Decisions
<table from Step 7, or "None — all decisions resolved" if Appendix C is clean>

## What to read next
- `/sdd-clarify <slug>` — resolve open decisions before writing the spec
- `/sdd-specify <slug>` — generate the functional spec from the SRS
- `/sdd-intake <slug>` — score readiness and extract REQ-NNN inventory
```

Report to user:
```
✅ Developer Context Brief written → specs/<slug>/developer-brief.md

  Glossary:     <N> terms defined
  Pain points:  <N> guardrails extracted
  Formulas:     <N> metrics explained with worked examples
  Open items:   <N> decisions still unresolved (see §Open Decisions)

Key insight: <one sentence summarizing the most critical implementation guardrail>
▶ Next: /sdd-clarify <slug>  (resolve open decisions before spec authoring)
```

## RULES

- **Plain English first, original language second.** Every formula and rule must be explained
  in English regardless of the SRS language. Where original-language terms add precision (e.g.
  Vietnamese term captures a nuance the translation doesn't), include both.

- **Worked examples are mandatory.** Every formula section must have at least one concrete
  numeric example. No exceptions. Abstract math alone is insufficient — developers implement
  from examples, not from symbols.

- **Quote the guardrails from pain points, not from FRs.** The FR says *what* to build. The
  pain point says *why* — and the *why* is the implementation constraint that prevents the
  bug from coming back. Always trace from pain point to guardrail.

- **Separate Actual from Forecast.** This is the single most common implementation error in
  financial/resource systems: mixing Actual (Timesheet) and Forecast (Booking/Allocation) data.
  Any metric that uses only Actual must say so explicitly. The Forecast Engine section must
  clearly label which half of every metric is Actual and which is Forecast.

- **Flag denominator guard requirements.** Every ratio metric (GM%, CPI, Utilization%, etc.)
  can divide by zero or produce misleading values with tiny denominators. If the SRS has a
  guard (e.g. "show N/A when denominator < threshold"), surface it as a guardrail. If the SRS
  does not have one, flag it as an open decision.

- **Do not collapse formula groups.** If the SRS has separate formulas for T&M and Fixed-Price
  contract types, explain both. Merging them produces bugs in mixed-contract portfolios.

- **Do not write the spec.** The brief explains the domain. It does not contain user stories,
  FRs, ACs, or task estimates. Those come from `sdd-specify` and `sdd-tasks`.

- **Do not invent thresholds.** If the SRS marks RAG thresholds as "illustrative" or
  "pending PMO confirmation", quote that status exactly. Do not present them as definitive.

- **Idempotent.** If `developer-brief.md` already exists for the slug, diff the SRS hash
  against the source hash in the brief header. If the SRS has changed, re-run and update;
  if not, report "brief is current" and exit.

## Trigger phrases

Activate this skill on:
- "explain the business logic" / "what does this metric mean"
- "I don't understand the formula" / "translate the SRS"
- "what's the business context" / "PMO logic" / "domain explanation"
- "explain billing efficiency" / "explain utilization" / "explain EVM"
- "developer brief" / "context brief" / "business glossary"
- "what does [metric name] measure" / "why does [FR] exist"
- When an SRS is in a foreign language and developer needs to implement from it
- After `/sdd-intake` passes, before `/sdd-clarify`, when the domain is unfamiliar

## Pipeline position

```
Raw SRS
  └─→ /srs-explain     ← HERE: developer understands the domain
  └─→ /sdd-intake      ← readiness gate + REQ inventory
  └─→ /sdd-clarify     ← resolve open decisions
  └─→ /sdd-specify     ← generate spec (user stories, FRs, ACs)
  └─→ /sdd-plan        ← technical plan
  └─→ /sdd-tasks       ← task breakdown
  └─→ /sdd-implement   ← build
  └─→ /sdd-audit       ← verify implementation matches spec
```

`/srs-explain` is non-blocking — it does not gate any other phase. It can run at any time,
including mid-implementation when a developer hits a metric they don't understand.
