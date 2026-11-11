---
name: sdd-estimate
description: Produce a project implementation estimate — per-function XLSX with role breakdown and an interactive HTML report covering calendar months, AI token cost, assumptions, risks, and phased timeline. Task granularity and token cost calibrated from the project's own measured SDD actuals (lifecycle.db, session JSONL); effort bands from a large enterprise WBS baseline.
tags: [sdd, estimate, pm, planning]
---

## Arguments

`$ARGUMENTS` — one of:
- Path to a WBS / CSV product breakdown, or a **Product Structure workbook** (PBS from `/product-structure-generator`) — the Product Breakdown tab is treated as a function list; existing FE/BE/QC/BA/Design/PM columns are anchored as the Human estimate baseline
- Path to a tender / SOW / requirements doc (PDF, XLSX, or MD)
- A free-text project description
- Multiple paths separated by space

## What this skill produces

Two files saved to `docs/backlog/srs/estimates/` (or a path you specify):

| File | Purpose |
|------|---------|
| `{slug}-Estimate.xlsx` | Per-function estimate with role breakdown (colour coding, freeze panes, multiple sheets, live formulas) |
| `{slug}-Estimate.html` | Self-contained interactive report. All estimate data embedded as `<script type="application/json" id="data">` blocks rendered by JS. Uses CDN-hosted libraries. Tabbed layout: Role Breakdown · Phase Summary · Timeline · Calendar · AI Saving Rates · Token Cost · WBS Detail · Risk Table · Assumptions · Next Steps · Calibration |

Both produced by default. If the input WBS already has BE estimates per row, anchor to them; add `AI BE = Human BE × (1 − saving rate)` as a derived column.

---

## Step 0 — Calibrate granularity and token cost from actuals

Calibrates **two things only**: task granularity and token cost. The ledger cannot give a saving rate — see hard limit below.

```bash
em metrics             # human-readable report; exit 1 = do not calibrate
em metrics --json      # same figures for scripting
em metrics -f <slug>   # scope to one feature
em metrics -r <path>   # read another project's ledger (Mode A)
```

Read the `Mode:` line before any figure. Never quote a calibration from zero rows.

### Mode gate (N = done-task count)

| N | Mode | What to calibrate from |
|---|---|---|
| **0** | **A — no history** | A comparable delivered project (`em metrics -r <ref>`), else the 0c baseline |
| 1–29 | B — thin | 0c baseline as the figure; ledger as sanity check only. State `n=<N>` in the Assessment |
| ≥30 | C — usable | The project's own ledger, provided integrity is clean |

An empty ledger is not a clean ledger; `em metrics` says `Mode: A`. See `references/calibration.md` for Mode A borrow procedure, integrity findings, and wall-clock git signal.

### 0c baseline — n=591 done tasks (use when Mode A or B)

Tokens/task ~18.3k (10,812,100 real / 118 sessions ÷ 591 tasks) · tasks/feature median 19 (p25 10, p75 42, range 3–94, 22 features) · BE d/task ~0.11 (median 45 min, n=341) · tasks/session ~2.5 (188 / 479) · agent min/task ~4.4 (deduped, do not plan on it). Cross-check: 0.11 × 19 ≈ 2.1 BE d/feature. 18.3k/task is a floor; complex projects land 30–50× higher — ⚠ per-category tokens-per-AI-dev-day model is unresolved (see `references/calibration.md` 0c). Full table: `references/calibration.md` 0c.

### 0b — Measure tokens from session JSONL

```bash
em session-tokens ~/.claude/projects/-<project-abs-path-with-slashes-as-hyphens>/ --json \
  | jq '{sessions: length, total: ([.[].total_tokens]|add),
         first: ([.[].start_date]|min), last: ([.[].start_date]|max)}'
```

Use `total_tokens` only (30–458× split ratio); blended rate; sum all submodule session dirs. See `references/calibration.md` 0b.

### 0d — Hard limit: never derive an AI saving rate from the ledger

`human_time_mins` is a sizing bucket, not a measurement; dividing agent time by it yields nonsense (52.7% raw / 88.5% deduped). The Step 3 saving rates stay judgement-based. Detail: `references/calibration.md` 0d.

---

## Step 1 — Convert inputs, chunk, and index

Convert every input (PDF, DOCX, PPTX, XLSX) to Markdown with `convert_office`. Save alongside
originals as `{name}.md`. Split files exceeding 500 lines on logical boundaries
(`{name}-part1.md`, …). Index all converted chunks with `index_files`. Query via `search_project`
during later steps instead of re-reading raw files.

Extract: task/function list (ID, name, layer, role), existing BE estimates (authoritative — do not change), tech stack (propose two labelled options if unspecified), and unknowns (mark A1, A2, … for the assumptions register).

---

## Step 2 — Estimate Human FE and BE days per task

Estimate `Human FE` and `Human BE` independently per task. `Total Dev = FE + BE`. Read `sizing-heuristics.md` for sizing bands, bidding calibration, and integration overhead constants.

## Step 3 — Derive AI FE, AI BE, and dev self-test overhead

```
AI FE = Human FE × (1 − saving_rate)
AI BE = Human BE × (1 − saving_rate)
```

Apply per-category rates from `saving-rates.md`. Do not use a flat 50%.

Add dev self-test overhead per task (human supervision not compressed by saving rate — AI mode
only, not added to human estimate). See `sizing-heuristics.md` → "Dev self-test overhead" for
per-complexity band values (0.01–0.10 d/task).

```
AI Self-Test total         = Σ (self_test_overhead_d per task)
AI Total (incl. self-test) = AI FE + AI BE + AI Self-Test total   ← headline AI figure
Effective AI saving %      = 1 − (AI FE + AI BE + AI Self-Test) / (Human FE + Human BE)
```

Self-test total does **not** scale through the 2.5× role multiplier. Report both raw saving %
(implementation only) and effective saving % (including self-test).

---

## Step 4 — Apply role breakdown

`Total Dev = Human FE + Human BE` = 40% of the full-team project total.

| Role | % of Total | Multiplier on Total Dev |
|------|---|---|
| Dev – Frontend (FE) | ~14–20% | FE ÷ (FE+BE) × 1.0 |
| Dev – Backend (BE) | ~20–26% | BE ÷ (FE+BE) × 1.0 |
| QC / Testing | 15% | 0.375× |
| BA | 15% | 0.375× |
| Design / UX | 7.5% | 0.1875× |
| DevOps / Infra | 7.5% | 0.1875× |
| PM | 15% | 0.375× |
| **Total** | **100%** | **2.5×** |

```
Human Total MD = (Human FE + Human BE) × 2.5
AI Total MD    = (AI FE    + AI BE   ) × 2.5
```

Always state FE+BE separately; full-team man-days = (FE+BE) × 2.5. Never report FE or BE alone as the total.


## Step 5 — Build the XLSX estimate

Read `xlsx-spec.md` for sheet structure, column schema, colour conventions, formula patterns, and formula trap warnings.
---
## Step 6 — Build the HTML report

Read `html-report-spec.md` for the full HTML report specification — CDN stack, persistent header/cards, all eleven required tab specs, AG Grid configuration, Frappe Gantt setup, and print CSS rules.
---

## Step 7 — Verify HTML completeness

Before marking the HTML done, confirm every content area has a tab:

| Content area | Required tab |
|---|---|
| Summary totals · FE/BE split | Persistent header summary cards |
| Role Breakdown | `tab-roles` |
| Calendar months (raw + ×1.4) | `tab-calendar` |
| AI Token Cost with Risk column | `tab-tokens` |
| Phased Delivery Plan / Gantt | `tab-timeline` |
| Risk Assessment | `tab-risk` |
| Assumptions Register (A1–AN) | `tab-assumptions` |
| Next Steps | `tab-nextsteps` |
| Calibration provenance | `tab-calibration` |

Absent or thin tabs must be completed before reporting done. HTML must be self-contained.

## Step 8 — AI chatbot / virtual assistant (if in scope)

Read `ams-and-chatbot.md` (chatbot section) for scope-locking questions and typical effort ranges.
## Step 9 — Maintenance & AMS phase (if in scope)

Read `ams-and-chatbot.md` (AMS section) for P16 task template, Gantt format, and SLA/phase summary rules.

---

## Rules & Output

Hard rules — apply throughout:

- Anchor to existing WBS estimates — if the input has FE/BE per row, those are authoritative; add AI columns only.
- Estimate FE and BE independently per task; full-team man-days = (FE+BE) × 2.5.
- Human and AI columns always side by side — never just one.
- Add dev self-test overhead per task (AI mode only); it does not scale through the 2.5× multiplier.
- Apply category-specific saving rates from `saving-rates.md`; never a flat 50%.
- Mark every non-confirmed item as an assumption (A1–AN).
- No invented tech stacks — use the given stack or propose two clearly labelled options.
- Read the ledger through `em metrics` only; raw SQL `SUM()` over `time_spent_mins`/`total_tokens` overstates by ~5×.
- Never derive a saving rate from the ledger — `human_time_mins` is a sizing bucket, not a measurement.
- Never calibrate on estimated rows — honour `tokens_estimated=1` warnings and `/sdd-track` defaults (2000 / 6000 / 21000 / 22000).
- An empty ledger is not a clean ledger — read the `Mode:` line first; Mode A means borrow a comparable project.
- HTML data source is always inline JSON (`<script type="application/json">`); XLSX is never the machine-readable source.
- Fixed phases P0 / P14 / P15 are not derived from dev effort — store as `fixed_months` and return directly.
- All eleven HTML tabs are required; never invent a go-live date.

Before producing XLSX/HTML read `references/checklist.md` (full HTML/XLSX rules incl. fixed-phase durations, palette, sticky-table rules). Before reporting done, include every item in its Output checklist.
