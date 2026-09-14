---
name: sdd-estimate
description: Produce a project implementation estimate — per-function XLSX with role breakdown and an interactive HTML report covering calendar months, AI token cost, assumptions, risks, and phased timeline. Task granularity and token cost calibrated from the project's own measured SDD actuals (lifecycle.db, session JSONL); effort bands from a large enterprise WBS baseline.
tags: [sdd, estimate, pm, planning]
---

Produce a structured implementation estimate for a project or feature set.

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
| `{slug}-Estimate.html` | Self-contained interactive report. All estimate data embedded as `<script type="application/json" id="data">` blocks rendered by JS. Uses CDN-hosted libraries (any stack — see Step 6). Tabbed layout: Role Breakdown · Phase Summary · Timeline · Calendar · AI Saving Rates · Token Cost · WBS Detail · Risk Table · Assumptions · Next Steps · Calibration |

**Always produced by default** — no need for the user to request HTML or XLSX explicitly.

If a WBS file already contains BE estimates per row, **anchor to those figures** — do not replace them with invented sizes. Add `AI BE` as a derived column: `AI BE = Human BE × (1 − saving rate)`.

---

## Step 0 — Calibrate granularity and token cost from actuals

Use the SDD ledger to calibrate **two things only**: task granularity and token cost.
It cannot give you an AI saving rate — see the hard limit in 0d.

**Most estimates are bids on projects that have no history at all.** A new project's ledger is
empty, so 0a decides which mode you are in before any figure is read. Never skip to the queries.

Everything in 0a comes from one command — **`em metrics`**. It reads the live ledger
(`<project>/.em-sdd/data/lifecycle.db` → `sdd_tasks`), applies the integrity rules, and exits
**1** when the data cannot be calibrated on. Never hand-write SQL against the ledger: the rules
below are implemented in `rust-cli/src/commands/metrics.rs`, so a skill that re-derives them by
hand will drift.

```bash
em metrics             # human-readable report; exit 1 = do not calibrate
em metrics --json      # same figures for scripting
em metrics -f <slug>   # scope to one feature
em metrics -r <path>   # read another project's ledger (see Mode A)
```

### 0a. Mode gate — how much history exists?

`em metrics` reports the mode on its `Mode:` line. It is derived from the done-task count `N`:

| N | Mode | What to calibrate from |
|---|---|---|
| **0** | **A — no history (default for a new project or bid)** | A comparable delivered project (0a-1), else the 0c baseline |
| 1–29 | B — thin | 0c baseline as the figure; the ledger only as a sanity check. Say `n=<N>` in the Assessment |
| ≥30 | C — usable | The project's own ledger, provided integrity is clean |

**An empty ledger is not a clean ledger.** A new project has zero done rows, so every integrity
rule trivially passes. `em metrics` reports this explicitly rather than claiming `OK`:

```
Mode:              A — no history; borrow a comparable project or use the skill baseline
Integrity
  (no done tasks — nothing to check; an empty ledger is not a clean one)
```

Read the `Mode:` line before any figure. Never quote a calibration computed off zero rows.

#### 0a-1. Mode A — borrow a comparable project's actuals

The normal path for a bid. Pick a delivered project of similar type, stack, and team and point
`-r` at it — no need to enter its directory:

```bash
em metrics -r /path/to/comparable-delivered-project
```

Take `Tasks per feature`, `Tokens / task`, and `BE days / task` from that report. Name the
reference project and its `N` in the Assumptions Register: a borrowed baseline is a documented
analogue, never a measurement of the project being bid.

#### 0a-2. Mode C — what the integrity section is telling you

| Finding | Meaning | Action |
|---|---|---|
| `ERROR session smearing` | One session's totals were stamped onto every task row it covered, so raw `SUM()` over the column is inflated by the row count. Report shows groups, rows, and phantom minutes | **Blocking** (exit 1). Repair with `/sdd-sync-metrics`, re-run |
| `WARN … flagged tokens_estimated=1` | Those rows self-declare as estimates | Non-blocking; already excluded from `Tokens / task` |
| `WARN … /sdd-track default token constants` | Token counts sitting exactly on 2000 / 6000 / 21000 / 22000 came from `/sdd-track`'s phase-type default table and are priors even though flagged real | Non-blocking; discount the token figure accordingly |

On exit 1, **do not calibrate on the ledger.** Run `/sdd-sync-metrics` to backfill measured
values, then re-run `em metrics`. If it cannot be repaired (no session JSONL, no git history),
drop to Mode A and say which path you took in the Assessment MD.

`em metrics` already reports session-deduped `Agent min / task` and `Tokens / task`, so use those
rather than recomputing. It deliberately reports **no saving rate** — see 0d.

### 0b. Ground truth — measure tokens from session JSONL

The session files are the only unmediated record. They cannot be smeared.

```bash
em session-tokens ~/.claude/projects/-<project-abs-path-with-slashes-as-hyphens>/ --json \
  | jq '{sessions: length, total: ([.[].total_tokens]|add),
         first: ([.[].start_date]|min), last: ([.[].start_date]|max)}'
```

Divide by the done-task count for a measured tokens-per-task figure. Use `total_tokens` only —
this tool's `input_tokens`/`output_tokens` split is unreliable (cache tokens are folded into
output, giving ratios of 30–458×), so price with a blended rate, never per-direction.

Include every session directory belonging to the project — submodules get their own, named after
the submodule's absolute path (parent and each submodule must be summed).

### 0c. Reference baseline — internal SDD project (n=591 done tasks)

Default prior when the target project has no usable ledger of its own. Replace these with the
target project's own figures as soon as its ledger passes 0a.

| Metric | Measured | Confidence |
|---|---|---|
| Tokens / task | **~18.3k** (10,812,100 real tokens over 118 sessions ÷ 591 done tasks) | High — from session JSONL; upper bound, sessions also covered planning and todo work |
| Tasks per feature | median **19** (p25 10 · p75 42 · range 3–94, 22 features) | High — from `em tasks --status done --json` grouped by feature |
| Human sizing / task | median 45 min · mean 54.5 (n=341) | Convention only — see hard limit |
| → BE days per task | **~0.11** | Derived from the sizing convention |
| Tasks per session | ~2.5 (188 sessions / 479 tasks) | Medium |
| Agent min / task | ~4.4 after session dedup | Low — interruption-inflated, do not plan on it |

Granularity cross-check: 0.11 BE days/task × 19 tasks ≈ **2.1 BE days per feature**, landing inside
the "Standard CRUD module" band in Step 2. Note the spread is wide (p25 10 → p75 42 tasks), so use
the median only for a first pass and size real features from the Step 2 table. If your decomposition
lands far from 0.1 BE days/task, the task list is too coarse or too fine — fix the decomposition,
not the rate.

Token cost: use the **per-category tokens-per-AI-dev-day** model (Step 7 — not a flat 18.3k/task figure).
The 0c baseline is valid for granularity (tasks/feature, BE days/task) only; 18.3k tokens/task is a
lower-bound. Real projects with integration and complex logic routinely land 30–50× higher at the
project level. Divide by **all** done tasks when measuring actuals — the token total covers planning
and abandoned work too.

### 0d. Hard limit — never derive an AI saving rate from the ledger

`human_time_mins` holds ~15 distinct round values (5/10/15/20/25/30/40/45/50/60/90/120/150/180)
that match `/sdd-track`'s phase-type default table. It is a **sizing bucket entered up front, never
an observation.** Dividing measured agent time by an estimated human time is estimate-vs-measurement
and yields nonsense in both directions: 52.7% on raw sums, 88.5% after session dedup. Neither is
evidence, and reporting either as "measured" is fabrication.

Two further reasons the agent side is not comparable:
- **Interrupted sessions.** A task started, abandoned, and resumed hours later records the whole
  span, so a session total is an *upper bound* on active model time.
- **Human supervision is unrecorded.** Prompting, review, correction, and re-runs never enter
  `time_spent_mins`, so the same figure is simultaneously an *under*-count of real delivery cost.

The Step 3 saving rates stay judgement-based. Do not "update" them from the ledger.

### 0e. Wall-clock from git (weak signal)

```bash
git log --format='%ct' --grep="(<NNN-" | sed -n '1p;$p'   # newest and oldest commit → span
```
In repos where FE/BE are submodules the parent holds only spec churn: observed spans were 0–1 days
for most features against real multi-day delivery. Never use parent-repo commit or insertion counts
as a size proxy.

---

## Step 1 — Convert inputs, chunk, and index

**Run this first, before any estimation work.** Converts all input documents to MD for RAG
indexing so later steps can query them via `search_project` instead of re-reading raw files.

### 1a — Convert to MD

For every input file (PDF, DOCX, PPTX, XLSX, WBS), convert to Markdown using `convert_office`:

```
convert_office({ path: "docs/input/requirements.pdf" })
convert_office({ path: "docs/input/wbs.xlsx" })
```

Plain-text and existing MD files skip this step. Save converted files alongside the originals
with a `.md` extension (e.g. `requirements.md`, `wbs.md`).

### 1b — Chunk large files

```bash
wc -l *.md   # check each converted file
```

If any file exceeds 500 lines, split on logical boundaries (sections, modules, phases).
Name chunks `{original}-part1.md`, `{original}-part2.md`, etc.
Index chunks individually; do not index the unsplit file when chunks exist.

### 1c — Index into RAG

```
index_files({ paths: ["docs/input/requirements.md", "docs/input/wbs.md", ...] })
```

Confirm success. During estimation, use `search_project` to query indexed source material
instead of re-reading whole files.

### 1d — Extract from indexed content

Query or read the converted files to extract:
- **Task / function list** — ID, name, description, layer, responsible role
- **Existing estimates** — if the WBS already has BE days per row, those are authoritative; do not change them
- **Tech stack** — if not specified, propose two options and label clearly
- **Known facts** — confirmed integrations, existing systems, team size, deadline
- **Unknowns** — mark A1, A2, … for the assumptions register

| Input type | Approach |
|---|---|
| WBS with existing BE estimates | Anchor to source BE; add AI BE column; fill blanks for genuinely estimable rows |
| Function list / SOW (no estimates) | Estimate Human BE per task from sizing heuristics; derive AI BE |
| Free-text description | Decompose into tasks, then estimate |

---


## Step 2 — Estimate Human FE and BE days per task

Each task gets **two separate effort figures**:
- `Human FE` = one senior/mid frontend engineer's days (React/Vue/Angular components, pages, forms, responsive design, a11y, data display).
- `Human BE` = one senior/mid backend engineer's days (APIs, data models, business logic, integrations, auth engines, DevOps, migrations).

Estimate both independently. Many tasks are pure FE (0 BE) or pure BE (0 FE). Most CRUD screens are split.
Total Dev per task = FE + BE. This combined figure is the **base unit** for all downstream formulas.

Read `.claude/skills/sdd-estimate/sizing-heuristics.md` for BE and FE sizing heuristic bands, bidding calibration rules, and integration overhead constants — consult during Step 2 when assigning effort to each task.

## Step 3 — Derive AI FE and AI BE, then add dev self-test overhead

```
AI FE = Human FE × (1 − saving_rate)
AI BE = Human BE × (1 − saving_rate)
```

Apply saving rate per task category. These rates are empirically calibrated — do not apply a flat 50% to everything.

### AI saving rates (calibrated)

Read `.claude/skills/sdd-estimate/saving-rates.md` for the full per-category saving-rate table.

### Dev self-test overhead

After deriving AI FE and AI BE, add a **dev self-test overhead** per task — the human supervision
time that the saving rate does not compress (running the app, verifying the flow, deciding to
re-prompt or accept). This is AI-assisted mode only; do not add it to the human estimate.

Read `.claude/skills/sdd-estimate/sizing-heuristics.md` → "Dev self-test overhead" for the
per-complexity band values (0.01–0.10 d / task) and the project-level formula.

Key formulas:
```
AI Self-Test total = Σ (self_test_overhead_d per task)
AI Total (incl. self-test) = AI FE + AI BE + AI Self-Test total   ← headline AI figure
Effective AI saving % = 1 − (AI FE + AI BE + AI Self-Test) / (Human FE + Human BE)
```

The self-test total does **not** scale through the 2.5× role multiplier — it is dev supervision,
not a deliverable role. Report both the raw implementation saving % and the effective saving %
so the report is honest about real dev-time reduction.

## Step 4 — Apply role breakdown

**Total Dev = Human FE + Human BE** (estimated separately in Step 2).
Total Dev = 40% of the full-team project total. Derive all other roles from Total Dev:

| Role | % of Total | Multiplier on Total Dev (FE+BE) |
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

**Always state clearly**: "Total Dev = FE + BE. Full-team man-days = (FE+BE) × 2.5."
Never report FE or BE alone as the total — either is only part of the dev effort.
The FE/BE split % shown in the Role Breakdown is derived from the per-task estimates, not fixed.
---

## Step 5 — Build the XLSX estimate

Use `openpyxl` (Python) to produce a styled multi-sheet XLSX. Use `bash` to run the script if needed.

Read `.claude/skills/sdd-estimate/xlsx-spec.md` for sheet structure, column schema, colour conventions, formula patterns, and formula trap warnings.

## Step 6 — Build the HTML report

Read `.claude/skills/sdd-estimate/html-report-spec.md` for the full HTML report specification — CDN stack, persistent header/cards, all eleven required tab specs (Role Breakdown, Phase Summary, Timeline, Calendar, AI Saving Rates, Token Cost, WBS Detail, Risk, Assumptions, Next Steps, Calibration), AG Grid configuration, Frappe Gantt setup, and print CSS rules.

## Step 7 — Verify HTML completeness

The HTML report (Step 6) is the primary narrative artefact for human review.
Before marking the HTML done, confirm every content area is covered by a tab:

| Content area | Required HTML tab |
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

If any tab is absent or materially thinner than the content area above requires, complete it
before reporting done. The HTML must be self-contained — a reviewer needs no other file.


## Step 8 — AI chatbot / virtual assistant (if in scope)

Read `.claude/skills/sdd-estimate/ams-and-chatbot.md` (chatbot section) for scope-locking questions and typical effort ranges.

---

## Step 9 — Maintenance & AMS phase (if in scope)

Read `.claude/skills/sdd-estimate/ams-and-chatbot.md` (AMS section) for the P16 standard task template, Gantt entry format, and SLA/phase summary display rules.

## Rules

- **Anchor to existing estimates.** If the input WBS already has FE/BE figures per row, those are authoritative; do not change them — add AI FE and AI BE as derived columns.
- **Always add dev self-test overhead.** In AI-assisted mode, add a per-task self-test overhead on top of `AI FE + AI BE`. Use the complexity-band table in `sizing-heuristics.md`. This overhead does NOT scale through the 2.5× role multiplier. Report both raw saving % (implementation only) and effective saving % (including self-test).
- **FE and BE are separate.** Always estimate FE days and BE days independently per task. Never collapse to a single "dev days" figure. Full-team man-days = (FE+BE) × 2.5.
- **Both columns always.** Always show Human (without AI) and AI (with AI) side by side. Never just one.
- **Mark all non-confirmed items** as assumptions with a ref code (A1–AN).
- **No invented tech stacks.** Use what is given, or propose two options labelled clearly.
- **No flat AI multiplier.** Apply category-specific saving rates. Using 50% uniformly over-estimates AI benefit on security, integration, and infrastructure tasks.
- **Read the ledger through `em metrics`, never raw SQL.** It applies session dedup and the integrity rules in one place (`rust-cli/src/commands/metrics.rs`) and exits 1 when the data is unusable. Raw `SUM()` over `time_spent_mins` / `total_tokens` overstates by ~5× because those columns hold per-session values stamped on every task row.
- **Never derive a saving rate from the ledger.** `human_time_mins` is a sizing bucket, not a measurement. Use the ledger for granularity and token cost only (Step 0d).
- **Never calibrate on estimated rows.** `em metrics` already excludes `tokens_estimated=1` from `Tokens / task` and warns when values sit exactly on `/sdd-track`'s defaults (2000 / 6000 / 21000 / 22000). Honour those warnings — calibrating on prior AI estimates is self-referential.
- **An empty ledger is not a clean ledger.** A new project has zero done tasks, so every integrity rule trivially passes. Read the `Mode:` line from `em metrics` first: Mode A → borrow a comparable project with `em metrics -r <ref>`, or use the 0c baseline. Never report a calibration computed from zero rows.
- **Use CDN libraries freely.** React, Vue, Alpine, Chart.js, ApexCharts, AG Grid, DataTables, Frappe Gantt, GSAP, Tailwind, Bootstrap — any CDN-hosted lib is acceptable. Pin exact versions. Keep lib choices consistent within one file.
- **Inline JSON is always the data source.** All estimate data in `<script type="application/json" id="data">`. Rendering layer reads from it — never hard-codes numbers into HTML.
- **Required charts**: role doughnut, role grouped bar, phase stacked bar, token cost bar. Optional: Pareto combo chart when WBS ≥ 100 rows.
- **WBS tab uses a proper grid library.** AG Grid Community (preferred) or DataTables — search, sort, filter, column resize out of the box; no custom JS filter loop.
- **Totals rows at the bottom only.** Never inline.
- **Calendar formula must be explicit**: `days ÷ team ÷ 22 = X mo`; show ×1.4 adjusted column.
- **Timeline must include fixed calendar phases.** Three standard phases are NOT derived from dev effort and must always appear in the Gantt:
  | Phase | Default duration | When to adjust |
  |---|---|---|
  | Discovery & Planning (P0) | 3 weeks (0.75 mo) | Use 2 wks if scope is pre-locked; 4 wks if complex |
  | UAT + Go-Live (P14) | 3 weeks (0.75 mo) | Extend to 4 wks for 10K+ user rollouts |
  | Warranty / Hypercare (P15) | 4 weeks (1.0 mo) | Extend per contract; include AMS handover |
  Store as `fixed_months` on the gantt entry. The `months()` function must check `fixed_months != null` and return it directly instead of computing from `be * 2.5 / team / 22 * 1.4`.
  Discovery (P0) must appear before P1 in the gantt order; P1's `deps` must include P0.
  Render fixed-phase bars with a dashed white border so reviewers can distinguish them from dev phases.
- **HTML report is tabbed, never one scroll page.** All eleven required tabs (Step 6 table) or the report is incomplete — Timeline, Assumptions, and Calibration included. Header, summary cards, and explainer stay outside the tab bar; print CSS expands all panels so a PDF export keeps every section.
- **Timeline must be internally consistent.** Same phases and durations as the Gantt; dependency-driven bar positions; both Human and AI-assisted modes. Relative months (`M1…`) unless the input supplies a real start date — never invent a go-live date.
- **Derived XLSX cells are formulas, source cells are literals.** Rates live once on a `Rates` sheet and are referenced by lookup. Set `wb.calculation.fullCalcOnLoad = True`.
- **The XLSX is never the machine-readable source.** openpyxl writes formulas with no cached value. Emit computed figures to the HTML inline JSON; that is the artefact that gets indexed, diffed, and quoted. Never re-read the workbook you just wrote.
- **One color-token palette across the whole report.** `--brand-header: #1f3a63` for the page
  banner, every `<thead>`, and the active tab — never mix in a second Tailwind blue for the same
  role. Save-rate badges use the shared `saveBadgeClass()` thresholds (≥50% green / ≥35% orange /
  else red) everywhere a saving % renders.
- **Every plain HTML table gets a sticky header and sticky first column.** Wrap it in
  `.tbl-wrap` (Step 6, "Sticky tables"); AG Grid on the WBS tab is exempt — it ships its own
  fixed header and `pinned: 'left'` column instead. Every `<th>` is sized to fit its own header
  label without wrapping or clipping — never tune a column width to the numeric payload alone.

### Output checklist
When finished, report:
- Paths to output files: XLSX and HTML
- Input files indexed into RAG (Step 1c): list paths and chunk count if split
- Total human FE days and BE days (separately)
- Total AI FE days and BE days (separately)
- AI Self-Test overhead total (dev-days)
- AI Total incl. self-test (AI FE + AI BE + AI Self-Test)
- Total Dev man-days human and AI (FE+BE, before 2.5×; AI figure uses AI FE+BE only, self-test not multiplied)
- Full-team man-days human and AI ((FE+BE)×2.5)
- Raw AI saving % (implementation only, before self-test)
- Effective AI saving % (implementation + self-test combined)
- Contingency lines: Human +12% = X MD, AI-agent +20% = Y MD
- Count of AI-filled rows (needs team review)
- Count of integration tasks; total overhead added (h-days, AI-days)
- Total tokens estimated (M), model used for cost, estimated cost — with risk flag if >$500
- Calibration mode (A borrowed / B thin / C own ledger) with done-task count `N`, reference project if borrowed, tokens/task and tasks/feature used, session dedup status
- Calendar months at recommended team size (×1.4 overhead)
- Top 3 risks
