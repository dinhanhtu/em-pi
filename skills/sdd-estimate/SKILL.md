---
name: sdd-estimate
description: Produce a project implementation estimate — per-function XLSX with role breakdown and an interactive HTML report covering calendar months, AI token cost, assumptions, risks, and phased timeline. Task granularity and token cost calibrated from the project's own measured SDD actuals (lifecycle.db, session JSONL); effort bands from a large enterprise WBS baseline.
tags: [sdd, estimate, pm, planning]
---

## Arguments

`$ARGUMENTS` — one of:
- Path to a WBS / CSV product breakdown, or a **Product Structure workbook** (PBS from `/product-structure-generator`)
- Path to a tender / SOW / requirements doc (PDF, XLSX, or MD)
- A free-text project description
- Multiple paths separated by space

## What this skill produces

Two files saved to `docs/backlog/srs/estimates/` (or a path you specify):

| File | Purpose |
|------|---------|
| `{slug}-Estimate.xlsx` | Per-function estimate with role breakdown (colour coding, freeze panes, multiple sheets, live formulas with **cached values**) |
| `{slug}-Estimate.html` | Self-contained interactive report. All estimate data embedded as `<script type="application/json" id="data">` block rendered by JS. Tabbed layout: Role Breakdown · Phase Summary · Timeline · Calendar · AI Saving Rates · Token Cost · WBS Detail · Risk Table · Assumptions · Next Steps · Calibration |

Built by `em estimate` — an agent supplies **judgment only** (task list with sizing); the tool handles all arithmetic and output.

---

## Step 0 — Calibrate granularity and token cost from actuals

Calibrates **two things only**: task granularity and token cost. Read `references/calibration.md` for the Mode gate (N thresholds A/B/C), 0c baseline statistics, 0b session-token bash block, 0d hard limit, and Mode A borrow procedure.

```bash
em metrics             # human-readable report; exit 1 = do not calibrate
em metrics --json
em metrics -f <slug>   # scope to one feature
em metrics -r <path>   # read another project's ledger (Mode A)
```

---

## Step 1 — Convert inputs, chunk, and index

Convert every input (PDF, DOCX, PPTX, XLSX) to Markdown with `em convert <file> --out <name>.md`. Split files exceeding 500 lines. Index all converted chunks with `index_files`. Query via `search_project` during later steps.

Extract: task/function list, existing BE estimates (authoritative), tech stack, unknowns (mark A1, A2, …).

---

## Step 2 — Estimate Human FE and BE days per task

Estimate `Human FE` and `Human BE` independently per task. `Total Dev = FE + BE`. Read `sizing-heuristics.md` for sizing bands, bidding calibration, and integration overhead constants.

---

## Step 3 — Derive AI FE, AI BE, and dev self-test overhead

Apply per-category rates from `saving-rates.md`. Do not use a flat 50%.

```
AI FE = Human FE × (1 − saving_rate)
AI BE = Human BE × (1 − saving_rate)
AI Self-Test total = Σ (self_test_overhead_d per task)   ← not scaled ×2.5
AI Total (incl. self-test) = AI FE + AI BE + AI Self-Test total
Effective AI saving % = 1 − (AI FE + AI BE + AI Self-Test) / (Human FE + Human BE)
```

For integration tasks: add +1.0 h-day / +0.55 AI-day overhead to BE. Set `integration: true` on the task row.

Read `sizing-heuristics.md` → "Dev self-test overhead" for per-complexity band values (0.01–0.10 d/task).

---

## Step 4 — Write estimate.json and run em estimate

Encode all judgment into `estimate.json` (see `references/estimate-json.md` for the full field table and default rates). Then:

```bash
# Print a minimal starting template
em estimate example > my-project-estimate.json

# Validate + show all computed figures (exits 2 on any error)
em estimate calc my-project-estimate.json

# Build XLSX + HTML to docs/backlog/srs/estimates/
em estimate build my-project-estimate.json

# Or specify output directory and formats
em estimate build my-project-estimate.json --out-dir /tmp/estimates --formats xlsx,html
```

The tool enforces:
- All derived figures computed from formulas
- Every formula cell written **with a cached result** (XLSX is machine-readable)
- All eleven HTML tabs populated; inline JSON is the data source
- Save-rate badges: green ≥50% / orange ≥35% / red <35%
- Fixed phases P0/P14/P15 returned from `fixed_months`, never derived from dev effort
- Contingency: human +12%, AI +20%

---

## Step 5 — AMS / chatbot (if in scope)

Read `ams-and-chatbot.md` for P16 task template, Gantt format, scope-locking questions, SLA rollover rules, and chatbot effort ranges.

---

## Rules

- **Anchor to existing estimates.** If the input WBS already has FE/BE figures per row, those are authoritative; add AI FE and AI BE as derived columns only.
- **FE and BE are separate.** Never collapse to a single "dev days" figure.
- **Mark all non-confirmed items** as assumptions (A1–AN).
- **No flat AI multiplier.** Apply category-specific saving rates.
- **Read the ledger through `em metrics`**, never raw SQL.
- **Never derive a saving rate from the ledger.** Use it for granularity and token cost only.
- **Never calibrate on estimated rows.** Honour `tokens_estimated=1` warnings.
- **An empty ledger is not a clean ledger.** Read the `Mode:` line first.
- **Fixed phases P0/P14/P15/P16** are stored as `fixed_months`; not derived from dev effort.
- **Never invent a go-live date.** Use relative months (M1…) unless a real start date is supplied.

Before reporting done, include every item in the Output checklist in `references/checklist.md`.
