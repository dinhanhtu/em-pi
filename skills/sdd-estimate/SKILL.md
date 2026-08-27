---
name: sdd-estimate
description: Produce a project implementation estimate — per-function XLSX with role breakdown and an interactive HTML report covering calendar months, AI token cost, assumptions, risks, and phased timeline. Task granularity and token cost calibrated from the project's own measured SDD actuals (lifecycle.db, session JSONL); effort bands from a large enterprise WBS baseline.
tags: [sdd, estimate, pm, planning]
---

Produce a structured implementation estimate for a project or feature set.

## Arguments

`$ARGUMENTS` — one of:
- Path to a WBS / CSV product breakdown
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

### BE sizing heuristics (pure backend only)

Bands derived from a large enterprise WBS baseline (~2,300 task rows, 21 modules, ~1,000 BE days)
for a regulated line-of-business system. Treat them as starting ranges, not fixed truth.

| Task pattern | Human BE | Notes |
|---|---|---|
| Structural header / non-task text | 0 | No code deliverable |
| Simple flag / config variant | 0.1–0.2 | A conditional rule with no new screen or endpoint |
| Simple read / lookup endpoint | 0.25–0.5 | Single-field lookup, render one or two entity attributes |
| Basic CRUD field group | 0.5–1.0 | Form section with 3–6 fields, validation, save — backend only |
| Standard CRUD module (API only) | 1.0–2.0 | REST endpoints: list, get, create, update, delete |
| Business rule / validation logic | 1.0–2.5 | One eligibility or prerequisite check against existing state |
| Standard CRUD + list + export (backend) | 1.5–3.0 | API + pagination + CSV/PDF generation |
| Complex transactional / stateful flow | 2.0–5.0 | Multi-step with concurrency lock, pre-conditions, rollback |
| External integration (known API) | 3.0–6.0 | REST/SOAP with known spec; request/response mapping. **Add +1.0 human-day +0.55 AI-day overhead per task — see Integration overhead in Bidding calibration.** |
| External integration (unknown protocol) | 5.0–10.0 | Third-party or regulator API; spec unavailable at estimate time |
| Allocation / scheduling algorithm | 5.0–10.0 | Auto-matching with multi-factor constraints, backtracking |
| Security / privacy / MFA module | 3.0–8.0 | Auth flows, data masking, audit trails; AI saves little here |
| Infrastructure / CI-CD / DR setup | 3.0–8.0 | IaC, blue-green deploy, DR config; architecture decisions are human |
| ETL / data migration | 5.0–15.0 | Schema mapping, deduplication, integrity validation |
| Reporting module (backend SQL + export) | 1.5–3.0 | Query + PDF/CSV generation; FE layout is separate |
| AI / ML feature (model integration) | 4.0–10.0 | Scope must be locked before estimating; see Step 8 |

### FE sizing heuristics (pure frontend only)

| Screen / component tier | Human FE | Notes |
|---|---|---|
| Reused component / minor variant | 0.1–0.25 | Drops in an existing component with a config change |
| Simple display / read-only page | 0.25–0.5 | Renders API data; no interaction |
| S — Simple screen | 0.5–1.0 | ≤3 interactive elements; reuses design system; no custom layout |
| M — Standard screen | 1.0–2.0 | Form with 4–8 fields, validation, one interaction flow |
| L — Complex screen | 2.0–4.0 | Multi-section form, modal workflows, dynamic state, search/filter |
| Dashboard / data-viz screen | 2.0–4.0 | Charts, KPI cards, real-time or paginated data table |
| Design system / component library | 3.0–6.0 | Cross-portal shared components, tokens, responsive grid |
| UX wireframes + high-fidelity mockups | 3.0–8.0 | Deliverable is design artefact, not code; billed to Design role |
| WCAG / accessibility audit + remediation | 1.0–3.0 | Per-portal pass; automated scan + manual fix; scales with screen count |
| SEO / performance pass | 0.5–2.0 | Meta, sitemap, Core Web Vitals, CDN config |
| Mobile app screen (iOS + Android) | 4.0–8.0 | Cross-platform framework; separate from web FE |

**Never set any estimable task below 0.1 days (FE or BE) without written justification.**
UX wireframes and design artefacts → bill to Design role, not FE.

### Bidding calibration

- **Floor**: size at mid/senior level. Under-estimating to win creates delivery risk.
- **Ceiling**: do not pad beyond mid/senior-level actual effort. Use the heuristic table midpoint.
- **Contingency** — separate named line, never inflated into tasks:
  - **Human**: +**12%** on total man-days.
  - **AI agent**: +**20%** on total AI man-days — the extra 8% covers iteration loops, prompt retries, context-refresh overhead, and unexpected token bursts on complex tasks.
  Present as two explicit rows in the estimate so reviewers can see and challenge each independently.
- **Integration overhead** — every external integration task must add on top of its base estimate:
  - +**0.5 human-day** env setup (sandbox credentials, env vars, mock/stub wired) + **+0.25 AI-day**
  - +**0.5 human-day** dev self-test + example MD + **+0.30 AI-day**
  - **Total per integration task: +1.0 human-day, +0.55 AI-day.** Minimum 1 self-test MD per integration (vendor sandbox endpoint, sample request/response, field mapping, error scenarios, re-run command).
  - **Multi-vendor rule**: if a single integration pattern connects to more than one vendor, multiply the full task effort ×N vendors. Default assumption = **1 vendor per integration**; record as an explicit Assumptions Register entry.
- **AI agent delivery**: in AI-assisted projects the agent writes both FE and BE simultaneously. Estimate the human effort as if no AI; the AI saving (Step 3) then compresses both FE and BE independently.
---

## Step 3 — Derive AI FE and AI BE

```
AI FE = Human FE × (1 − saving_rate)
AI BE = Human BE × (1 − saving_rate)
```

Apply saving rate per task category. These rates are empirically calibrated — do not apply a flat 50% to everything.

### AI saving rates (calibrated)

| Category | Saving rate | Rationale |
|---|---|---|
| Security / privacy / MFA / pen-test | **30%** | Legal and regulatory mapping, compliance review — human expertise irreplaceable |
| External integrations (unknown or bespoke protocol) | **33%** | Protocol debugging and third-party handshake; AI can't test against the real system |
| Complex stateful logic (allocation engines, contention windows) | **40%** | Domain rules require a human SME; AI helps implement once the rules are known |
| Business rule / validation prerequisites | **42%** | AI generates the code well once rules are documented |
| Infrastructure / CI-CD / DR / monitoring | **35%** | Architecture decisions are human; boilerplate config helps |
| ETL / data migration scripting | **35%** | Schema mapping and data quality judgements are manual |
| Standard integration (known API/spec) | **45%** | AI generates client code, mapping, error handling well |
| Transactional flows (form-heavy: enrolment, ordering, payment) | **50%** | Form CRUD + validation; AI strong on boilerplate |
| Portal / kiosk / mobile UI sub-steps | **50%** | State transitions and display logic are boilerplate |
| Standard CRUD modules (maintenance forms, list/display) | **55%** | AI generates controllers, DTOs, test stubs efficiently |
| Reporting (SQL + layout + export) | **55%** | Templated SQL and PDF layout compress well |
| Tiny config variants (0.1–0.2d tasks) | **55%** | Virtually all boilerplate |

**Project average**: 45–50% saving across a typical enterprise system (high CRUD and reporting share).
This is a judgement figure. The SDD ledger can neither confirm nor refute it — see Step 0d.

---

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

### Sheet structure

| Sheet | Content |
|---|---|
| **WBS Estimate** | One row per task: WBS ID · Task · Category · Source Ref · Human FE · Human BE · Human Total · AI FE · AI BE · AI Total · AI Save% · Days Saved · AI-Filled? · Notes |
| **Phase Summary** | Subtotals per module/phase: source dev · AI-filled dev · Human FE · Human BE · Human Total · AI Total · saving % · days saved |
| **Summary Dashboard** | Overall totals · FE/BE split · role breakdown · calendar months (3/5/8/10 people) · token cost · risk table · next steps |

### Colour conventions
- **Blue** cells: figures taken directly from source WBS
- **Yellow** cells: estimates filled by AI for rows the source left blank — label with ⚠️ note
- **Phase header rows**: distinct background per phase (rotating palette)
- **AI Save % colour**: green ≥50% · orange 35–49% · red <35%

### Totals rows
Add two totals rows at the bottom of the WBS sheet:
- `TOTALS (ALL)` — sum all tasks
- `TOTALS (CORE excl. OPTIONAL)` — sum excluding optional/value-add tasks

### Live formulas, not baked numbers

Write **Excel formulas** for every derived cell. The reason is not token cost — it is that an
internal estimate gets argued with. A reviewer changes one saving rate or one BE figure and the
phase subtotals, role table, calendar, and cost all move. A literals-only workbook is a dead
snapshot: the reviewer edits a cell, the totals lie, and nobody notices.

| Cell class | Write | Example |
|---|---|---|
| Source figures (Human FE, Human BE, category, owner) | literal | `1.5` · `1.5` |
| Saving rates | literal, **once**, on a `Rates` sheet | `Rates!B7 = 0.55` |
| AI FE | formula | `=FE_col*(1-VLOOKUP(cat_col,Rates!$A:$B,2,FALSE))` |
| AI BE | formula | `=BE_col*(1-VLOOKUP(cat_col,Rates!$A:$B,2,FALSE))` |
| Human Total · AI Total | formula | `=FE_col+BE_col` · `=AI_FE_col+AI_BE_col` |
| Save % · days saved | formula | `=1-AI_total/Human_total` · `=Human_total-AI_total` |
| Phase subtotals · totals rows | formula | `=SUBTOTAL(109,F12:F84)` |
| Role table · calendar · token cost | formula off the totals | `=(FE_total+BE_total)*2.5` |

Rates belong on their own sheet and are referenced by lookup, never re-typed per row — the whole
point is that one edit repropagates.

**Token cost is a wash.** `f"=F{r}*(1-{rate})"` and `be * (1 - rate)` are the same line of script;
the model computes the same figures anyway for the HTML and the Assessment MD. Choose formulas for
the live-model property, not for savings that do not exist.

### The formula trap — no cached values

`openpyxl` writes the formula string and **no cached result**. Verified: a formula cell carries
`<f>` with no `<v>` in `xl/worksheets/sheet*.xml`, so every machine reader sees a blank:

| Reader | Sees |
|---|---|
| `openpyxl.load_workbook(data_only=True)` | `None` |
| `pandas.read_excel` | `NaN` |
| `convert_office` / RAG indexing (calamine, `rust-core/src/converter/xlsx.rs` → `Data::Empty`) | empty string |
| Excel / LibreOffice | the correct number, on open |

So the XLSX is for humans and must never be the machine-readable source. Consequences, all required:

- Set `wb.calculation.fullCalcOnLoad = True` so the file recalculates the moment it opens
  (writes `<calcPr fullCalcOnLoad="1"/>` — verified). Without it a reader may show blanks.
- Keep the computed figures in Python and emit them to the HTML (inline JSON). The HTML is the artefact that gets indexed, diffed, and quoted.
- Never point a later step, script, or `convert_office` call at the formula cells of the workbook
  you just wrote — it will read empty and silently report zeros.
- If Excel or LibreOffice is available, bake the cache once so the file is also machine-readable:
  `soffice --headless --convert-to xlsx --outdir <dir> <file>`. Optional, not assumed present.

---

## Step 6 — Build the HTML report

**Audience: internal.** This report is a planning and bid-preparation artefact for the delivery
team, not a customer deliverable. So it carries working figures in the open — assumed day rates,
AI-filled flags, calibration internals, unrounded totals — each labelled with where it came from.
Nothing here gets softened for presentation; if a figure is a guess, the tab says so.

HTML file built with **CDN-hosted libraries** (any stack that suits the output — React, Vue, Alpine, Chart.js, Tailwind, Bootstrap, AG Grid, Frappe Gantt, GSAP, etc.). **Tabbed layout — never one long scroll page.**

Persistent (outside the tab bar, visible on every tab):

- **Header** — project name · date · source files · what the FE/BE columns are
- **Summary cards** — source tasks · AI-filled tasks · human FE · human BE · human total dev · AI total dev · saving % · full-team MD
- **Explainer box** — what FE and BE mean; that Total Dev = FE+BE; full-team MD = (FE+BE) × 2.5

**Required tabs**, in this order:

| Tab label | Panel id | Content |
|---|---|---|
| Role Breakdown | `tab-roles` | **Chart** (top): doughnut of role share + grouped horizontal bar human vs AI MD per role. **Table** (below): seven roles × human MD · AI MD · saving % · MD saved — exact figures the chart summarises. |
| Phase Summary | `tab-phases` | **Chart** (top): horizontal stacked bar — human vs AI dev days per phase. **Table** (below): per module Hum FE · Hum BE · Hum Total · AI Total · Save% · Hum MD · AI MD; contingency footer rows after TOTAL (human +12%, AI-agent +20%). |
| Timeline | `tab-timeline` | **Frappe Gantt** (preferred) or CSS grid — dependency-aware bars, critical path, milestones, Human/AI toggle. **Table** (below): phase · duration (human mo) · duration (AI mo) · milestone — the numeric companion to the visual. |
| Calendar | `tab-calendar` | **Table**: 4 team sizes × raw months · ×1.4 adjusted months, recommended row highlighted. |
| AI Saving Rates | `tab-saving_rates` | **Table**: category · saving rate % · one-line rationale. |
| Token Cost | `tab-tokens` | **Chart** (top): vertical bar — estimated cost per model. **Table** (below): model · input $/M · output $/M · blended $/M · total tokens · est. cost · risk flag. |
| WBS Detail | `tab-wbs` | **AG Grid table** (full interactive): all estimable rows, search, sort, filter, column resize; checkbox toggles hide/show AI-filled rows. No chart — raw task data is the point. |
| Risk Table | `tab-risk` | **Table**: CRITICAL / HIGH / MEDIUM rows × area · risk description · mitigation. |
| Assumptions | `tab-assumptions` | **Table**: A1–AN · assumption text · impact if wrong · who confirms · status badge (open / confirmed). |
| Next Steps | `tab-nextsteps` | **Table**: ordered by urgency · action · owner · deadline badge. |
| Calibration | `tab-calibration` | **Table**: mode A/B/C · done-task count `N` · reference project if borrowed · tokens/task · tasks/feature · session dedup status · integrity warnings honoured. |

Assumptions and Calibration are not optional extras: the register limits liability when a
figure turns out wrong; Calibration makes the numbers auditable.

**Conditional tabs** — add only when the input actually supports them; never invent the input:

| Tab label | Panel id | Include when | Content |
|---|---|---|---|
| Staffing Ramp | `tab-staffing` | A deadline or target team size is given | **Table**: headcount per role per phase (`phase full-team MD × role % ÷ phase months ÷ 22`); flags phases exceeding stated team size. |
| Scope Options | `tab-scope` | The WBS flags optional / value-add rows | **Table**: core vs optional totals — what each cut removes; mirrors the XLSX `TOTALS (CORE excl. OPTIONAL)` row. |
| Effort Pareto | `tab-pareto` | The WBS has ≥100 estimable rows | **Chart** (top): bar + line combo — cumulative % of BE days. **Table** (below): top 20 tasks by BE days with running total %. |
| Cost Breakdown | `tab-cost` | Day rates are known or agreed | **Table**: rate × man-days per role, human vs AI, plus delta. Rates in one editable `RATES` constant at the panel top; every assumed rate stamped with its `A<n>` ref. |

### CDN stack — any library permitted

**Any CDN-hosted library is acceptable**: React, Vue 3, Alpine.js, Svelte (ESM), Tailwind CSS,
Bootstrap, Bulma, Pico CSS, Chart.js, ApexCharts, ECharts, Recharts, AG Grid, Tabulator,
DataTables, Frappe Gantt, vis-timeline, GSAP, Anime.js, Framer Motion, etc.
Pin exact versions for reproducibility. Load from jsDelivr, unpkg, esm.sh, or cdnjs.

**Recommended defaults** (best-in-class for this use case, proven for estimate reports):

```html
<!-- CSS framework — Tailwind play CDN (utility-first, elegant, no build step) -->
<script src="https://cdn.tailwindcss.com"></script>
<!-- OR Bootstrap 5 (component-first, equally valid) -->
<!-- <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet"> -->

<!-- Interactivity — Alpine.js (reactive tabs, filters, search; 15 kb; no build step) -->
<script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.14.1/dist/cdn.min.js"></script>
<!-- OR React 18 via ESM (for more complex component trees) -->
<!-- <script type="module">import React from 'https://esm.sh/react@18'; ...</script> -->

<!-- Charts — Chart.js (role donut, token bar, phase stacked bar; 60 kb) -->
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
<!-- OR ApexCharts (richer interactivity; 350 kb) -->
<!-- <script src="https://cdn.jsdelivr.net/npm/apexcharts@3.50.0/dist/apexcharts.min.js"></script> -->

<!-- Gantt — Frappe Gantt (dependency-aware, critical path, milestones; purpose-built) -->
<link href="https://cdn.jsdelivr.net/npm/frappe-gantt@0.6.1/dist/frappe-gantt.css" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/frappe-gantt@0.6.1/dist/frappe-gantt.min.js"></script>

<!-- WBS table — AG Grid Community (search, sort, filter, column resize; 1 MB) -->
<script src="https://cdn.jsdelivr.net/npm/ag-grid-community@32.2.2/dist/ag-grid-community.min.js"></script>
<!-- OR DataTables (lighter, simpler; pairs well with Bootstrap) -->
<!-- <link href="https://cdn.datatables.net/2.0.8/css/dataTables.bootstrap5.min.css" rel="stylesheet">
     <script src="https://cdn.datatables.net/2.0.8/js/dataTables.min.js"></script> -->

<!-- Animation (optional) — GSAP for smooth tab transitions and number count-ups -->
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
```

Add the canonical style block after CDN links — color tokens, sticky-table behaviour, and print
support all live in one place so every generated report renders identically:
```css
<style>
  /* ── Color tokens — single source of truth (calibrated from a delivered estimate,
       CT2607Z086) — do not substitute ad-hoc Tailwind blues per report ── */
  :root { --brand-header: #1f3a63; }
  .header-bg { background: var(--brand-header); }
  /* Phase-row stripe rotation — cycle by index % 13, plus a dedicated AMS/recurring row */
  .phase-row-0  { background:#e0e7ff; } .phase-row-1  { background:#fef3c7; }
  .phase-row-2  { background:#e0f2fe; } .phase-row-3  { background:#f0fdf4; }
  .phase-row-4  { background:#fdf4ff; } .phase-row-5  { background:#fff7ed; }
  .phase-row-6  { background:#ecfeff; } .phase-row-7  { background:#fff1f2; }
  .phase-row-8  { background:#f0fdfa; } .phase-row-9  { background:#fcf5ff; }
  .phase-row-10 { background:#fef2f2; } .phase-row-11 { background:#f0f9ff; }
  .phase-row-12 { background:#fffbeb; } .phase-row-ams { background:#f0fdf4; }
  /* Save-rate / status badges — thresholds: ≥50% good, ≥35% ok, else risk */
  .badge-sg { background:#dcfce7; color:#15803d; }
  .badge-so { background:#fed7aa; color:#c2410c; }
  .badge-sr { background:#fee2e2; color:#b91c1c; }
  .badge-warn { background:#fef9c3; color:#854d0e; font-size:10px; padding:1px 5px; border-radius:3px; }
  .badge-opt  { background:#ede9fe; color:#7c3aed; font-size:10px; padding:1px 5px; border-radius:3px; }
  /* Sticky header + sticky first column — apply to every plain HTML table (not AG Grid) */
  .tbl-wrap { overflow: auto; max-height: 70vh; }
  .tbl-wrap table thead th { position: sticky; top: 0; z-index: 10; background: var(--brand-header); color: #fff; white-space: nowrap; }
  .tbl-wrap table th:first-child, .tbl-wrap table td:first-child { position: sticky; left: 0; z-index: 5; }
  .tbl-wrap table thead th:first-child { z-index: 15; } /* corner cell: above both sticky axes */
  /* Gantt bars must survive print/PDF */
  .gantt .bar { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  /* Print: expand all tab panels */
  @media print { [x-show], .tab-panel { display: block !important; opacity: 1 !important; } }
</style>
```

### Color tokens — single source of truth

One palette, reused everywhere the same role appears — never mix a second blue for the header,
thead, or active tab:

- **`--brand-header: #1f3a63`** — the page banner (`.header-bg`), every table `<thead>`, and the
  active tab button. Replace generic `bg-blue-900` / `bg-blue-600` with `bg-[var(--brand-header)]`
  so the header colour is identical wherever it appears in the same report.
- **Phase-row stripes** — `phase-row-0` … `phase-row-12` (13-colour pastel rotation, applied via
  `'phase-row-'+(i % 13)` on the `<tr>`) plus `phase-row-ams` for the recurring-support row.
- **Save-rate badges** — `badge-sg` (green) / `badge-so` (orange) / `badge-sr` (red) via one
  shared threshold function, used everywhere a saving % renders (Role Breakdown, Phase Summary,
  AI Saving Rates, WBS Detail):
  ```js
  function saveBadgeClass(pct) { return +pct >= 50 ? 'badge-sg' : +pct >= 35 ? 'badge-so' : 'badge-sr'; }
  ```
  Never invent a different cut-off per tab.
- **Flag badges** — `badge-warn` (AI-filled row) and `badge-opt` (optional/value-add row).

### Sticky tables — header + first column (every table)

Every plain HTML `<table>` in every tab — Role Breakdown, Phase Summary, Calendar, AI Saving
Rates, Token Cost, Risk, Assumptions, Next Steps, Calibration, and the Timeline companion table
— wraps in `.tbl-wrap` so its header row and first column stay visible while the rest scrolls:

```html
<div class="tbl-wrap overflow-x-auto rounded border border-slate-200">
  <table class="w-full border-collapse text-xs">
    <thead>
      <tr>
        <th class="px-3 py-2 text-left">Phase</th>
        <th class="px-3 py-2 text-right">Human MD</th>
        <!-- … -->
      </tr>
    </thead>
    <tbody>
      <!-- keep any striping class (e.g. phase-row-N) on the <tr> — the sticky first <td>
           needs the same resolved background as the rest of its row, and browsers apply
           row-level background classes to sticky cells correctly only when the class stays
           on the <tr>, not copied onto individual cells -->
    </tbody>
  </table>
</div>
```

Rules:
- **Header row sticky** — `position: sticky; top: 0` on every `<th>`, handled globally by
  `.tbl-wrap table thead th` in the shared style block. No per-table CSS needed.
- **First column sticky** — `position: sticky; left: 0` on `th:first-child` / `td:first-child`,
  same global rule. This is always the row identifier (Phase, Role, WBS ID, Risk area,
  Assumption ref) — the column a reviewer still needs after scrolling right through the numeric
  columns.
- **Corner cell** gets the higher `z-index` (15) so it stays above both the sticky header row and
  the sticky first column of the rows scrolling beneath it.
- **AG Grid (WBS tab) is exempt.** It ships its own fixed header and `pinned: 'left'` column
  option — do not wrap it in `.tbl-wrap`; doing so double-applies sticky and breaks its virtual
  scroll.

#### Header column width — the title must never wrap or clip

The common failure: a column tuned to fit its numeric payload (`width:5%`, `width:7%`) is too
narrow for its own header label. Fix the width, not the symptom:

- Every `<th>` gets `white-space: nowrap` (set globally in `.tbl-wrap table thead th`) **unless**
  it deliberately uses the two-line label + sub-label pattern
  (`<span class="block text-[9px] font-normal opacity-70">…</span>`, e.g. "Hum FE" over "FE
  days") — that is an intentional two-row header, not a forced wrap, and may keep its own width.
- Size `<colgroup>` / `min-width` off the **header text**, not the numeric payload: a short
  header like "Save%" still needs enough padding-inclusive width to sit on one line at the
  report's `text-xs` size; a compound header like "Human Total" needs correspondingly more. When
  a column's tightest reasonable numeric width would clip its own header, widen the column —
  never shrink or wrap the title to fit the data.
- `table-layout: fixed` with tight `%` columns (Phase Summary spec below) is fine for the body
  once every header fits at that width — verify by reading the rendered header row, not by
  eyeballing the percentages.

### Data pattern — always inline JSON

Regardless of the UI library chosen, all estimate data lives in one or more inline JSON blocks.
The rendering layer reads from them — never hard-codes values into HTML:

```html
<script type="application/json" id="data">
{"tasks": [...], "phases": [...], "roles": [...], "tokens": [...], "risks": [...], "assumptions": [...]}
</script>
<script>
const D = JSON.parse(document.getElementById('data').textContent);
// D is the single source of truth — pass to render functions, Chart.js, AG Grid, Frappe Gantt
</script>
```

### Tab system

**Alpine.js (recommended)**:
```html
<div x-data="{ tab: location.hash.slice(1) || 'roles' }">
  <nav class="flex flex-wrap gap-1 sticky top-0 bg-white py-2 z-10">
    <button @click="tab='roles'; history.replaceState(null,'','#roles')"
            :class="tab==='roles' ? 'bg-[var(--brand-header)] text-white' : 'bg-white border'"
            class="px-3 py-1 rounded text-sm">Role Breakdown</button>
    <!-- … one button per tab … -->
  </nav>
  <div x-show="tab==='roles'" x-transition>…</div>
  <div x-show="tab==='wbs'"   x-transition>…</div>
</div>
```

**Bootstrap 5 (alternative)**:
```html
<ul class="nav nav-tabs sticky-top bg-white pt-2" id="mainTabs" role="tablist">
  <li class="nav-item"><button class="nav-link active" data-bs-toggle="tab"
      data-bs-target="#tab-roles" type="button">Role Breakdown</button></li>
</ul>
<div class="tab-content">
  <div class="tab-pane fade show active" id="tab-roles">…</div>
</div>
<script>
window.addEventListener('DOMContentLoaded', function() {
  var id = location.hash.slice(1);
  var btn = id && document.querySelector('[data-bs-target="#tab-'+id+'"]');
  if (btn) bootstrap.Tab.getOrCreateInstance(btn).show();
});
</script>
```

Rules that apply to every tab system:
- First tab visible in markup without JS (active class or `x-show` default).
- `#<panel>` hash in URL opens that tab on load and survives reload.
- Print CSS expands all panels — PDF export keeps every section.

### Charts — always paired with a detail table

**Pattern for every tab**: chart on top for visual overview, data table directly below for exact
figures. Charts summarise; tables are the source of truth. Never replace a table with a chart.

#### Sizing — compact and consistent

Charts MUST NOT fill the viewport. Every chart canvas lives inside a **fixed-height wrapper**:
```html
<!-- Single chart wrapper — use for Token Cost, Phase stacked bar, Pareto -->
<div style="position:relative; height:320px; max-width:780px; margin:0 auto 1.5rem">
  <canvas id="myChart"></canvas>
</div>
```

For tabs with **two charts side by side** (Role Breakdown: doughnut + horizontal bar):
```html
<div style="display:grid; grid-template-columns:1fr 1fr; gap:1.5rem; margin-bottom:1.5rem">
  <div style="position:relative; height:300px"><canvas id="roleDonut"></canvas></div>
  <div style="position:relative; height:300px"><canvas id="roleBar"></canvas></div>
</div>
```

Chart.js options **always** include `responsive: true, maintainAspectRatio: false` — this lets
the canvas fill its wrapper instead of expanding to the page height:
```js
options: { responsive: true, maintainAspectRatio: false, ... }
```

**Height reference** (apply consistently — all charts the same class of height):
| Chart type | Wrapper height |
|---|---|
| Doughnut (role share) | 300 px |
| Grouped horizontal bar (roles) | 300 px |
| Horizontal stacked bar (phases) | 300 px |
| Vertical bar (token cost) | 280 px |
| Bar + line combo (Pareto) | 280 px |

Use `max-width: 780px; margin: 0 auto` on single-chart wrappers to prevent them stretching
across the full panel on wide screens.

Use `max-width: 1200px` on two-column wrappers.

#### Required charts

| Tab | Chart | Type | Detail table |
|---|---|---|---|
| Role Breakdown | Role share of full-team MD | Doughnut | ✓ 7-role table |
| Role Breakdown | Human vs AI MD per role | Grouped horizontal bar | ✓ same table |
| Phase Summary | Human vs AI dev days per phase | Horizontal stacked bar | ✓ phase table |
| Token Cost | Estimated cost per model | Vertical bar + Risk colour | ✓ model cost table |
| Effort Pareto | Cumulative % of BE days | Bar + line combo | ✓ top-20 task table |

Chart.js example — role doughnut reading from inline JSON:
```js
new Chart(document.getElementById('roleDonut'), {
  type: 'doughnut',
  data: {
    labels: D.roles.map(r => r.name),
    datasets: [{ data: D.roles.map(r => r.human_md), backgroundColor: [...] }]
  },
  options: {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'right' } }
  }
});
```


### WBS table — AG Grid

AG Grid Community handles large WBS tables (1 000+ rows) with search, sort, column resize,
and column pinning — no custom JS needed. AG Grid ships its own sticky header and left-pinned
columns already, so do not wrap it in `.tbl-wrap` — see "Sticky tables" above:

```js
const gridOptions = {
  rowData: D.tasks,
  columnDefs: [
    { field: 'id',        headerName: 'WBS',      pinned: 'left', width: 90 },
    { field: 'phase',     headerName: 'Phase',     width: 200 },
    { field: 'task',      headerName: 'Task',      width: 280 },
    { field: 'category',  headerName: 'Category',  width: 200 },
    { field: 'human_fe',  headerName: 'Human FE',  type: 'numericColumn', width: 95 },
    { field: 'human_be',  headerName: 'Human BE',  type: 'numericColumn', width: 95 },
    { field: 'ai_fe',     headerName: 'AI FE',     type: 'numericColumn', width: 80 },
    { field: 'ai_be',     headerName: 'AI BE',     type: 'numericColumn', width: 80 },
    { field: 'save_pct',  headerName: 'Saving %',  width: 95,
      cellRenderer: p => saveBadge(p.value) },
    { field: 'ai_filled', headerName: 'AI',        width: 60,
      cellRenderer: p => p.value ? '<span class="badge-warn">AI</span>' : '' },
    { field: 'optional',  headerName: 'Optional',  width: 88,
      cellRenderer: p => p.value ? '<span class="badge-opt">Opt</span>' : '' },
    { field: 'notes',     headerName: 'Notes',     flex: 1, minWidth: 160 }
  ],
  defaultColDef: {
    resizable: true, sortable: true, filter: true,
    wrapHeaderText: true, autoHeaderHeight: true
  },
  domLayout: 'autoHeight'
};
agGrid.createGrid(document.getElementById('wbs-grid'), gridOptions);
```

Checkbox toggles (`hide AI-filled` / `show only AI-filled`) use AG Grid's external filter API:
```js
gridOptions.api.onFilterChanged(); // re-evaluate after checkbox state changes
```

### Phase Summary table spec

Column widths via `<colgroup>` — no library sets these automatically. Every width must still fit
its own header label without wrapping (see "Header column width" above); these percentages are a
starting point for a 700px+ wrapper, not a fixed rule:
```
c-phase(28%) | c-tasks(5%) | c-hfe(7%) | c-hbe(7%) | c-htot(8%) | c-atot(8%) | c-save(7%) | c-hmd(8%) | c-amd(8%)
```
Key rules:
- Wrap the table in `.tbl-wrap` — sticky header + sticky first column (Phase) apply here like
  every other table.
- FE/BE column header labels: use a light colour on dark backgrounds (never dark-on-dark).
- **Never append `%` after `r.pct`** if the value already contains `%`.
- Numeric cells: right-aligned, no-wrap.
- Contingency rows styled distinctly (e.g. blue row for human +12%, yellow for AI-agent +20%).
- Token Cost table: **Risk** column — red badge when cost > $500, green badge otherwise.


### Timeline tab (phase Gantt)

The visual form of the phased delivery plan — same phases, same durations.
Use **Frappe Gantt** (preferred — handles deps, critical path, milestones natively).
Fall back to CSS grid only when the CDN is unavailable.

Phase data stays inline JSON (same `D.phases` block used elsewhere):
```json
{ "id": "P1", "name": "Foundation", "fe_human": 50, "be_human": 70,
  "fe_ai": 26, "be_ai": 37, "team": 5, "deps": [], "milestone": "Env + auth live",
  "fixed_months": null }
```

Duration formula (shared between both rendering modes):
```js
function phaseMonths(p, mode) {
  if (p.fixed_months != null) return p.fixed_months;   // P0 / P14 / P15 / P16
  const dev = mode === 'ai' ? (p.fe_ai + p.be_ai) : (p.fe_human + p.be_human);
  return dev * 2.5 / p.team / 22 * 1.4;
}
```

**Frappe Gantt setup** — anchor at the start of the current month (or next month when today ≥ 20th, so the chart doesn't open mid-month):
```js
function buildGantt(mode) {
  // Anchor: start of current month; roll to next month if ≥ 20th so the chart opens cleanly.
  const _t = new Date();
  const ANCHOR = _t.getDate() >= 20
    ? new Date(_t.getFullYear(), _t.getMonth() + 1, 1)
    : new Date(_t.getFullYear(), _t.getMonth(), 1);
  const ends = {};
  // schedule: each phase starts after all deps end
  const tasks = D.phases.map(function(p) {
    const depEnd = p.deps.length
      ? new Date(Math.max(...p.deps.map(d => ends[d].getTime())))
      : new Date(ANCHOR);
    const m = phaseMonths(p, mode);
    const end = new Date(depEnd); end.setDate(end.getDate() + Math.round(m * 30));
    ends[p.id] = end;
    return {
      id: p.id, name: p.name,
      start: fmtDate(depEnd), end: fmtDate(end),
      dependencies: p.deps.join(','),
      custom_class: isCritical(p.id) ? 'critical-bar' : '',
      milestone: p.milestone
    };
  });
  // render
  document.getElementById('gantt').innerHTML = '';
  new Gantt('#gantt', tasks, {
    view_mode: 'Month',
    date_format: 'YYYY-MM-DD',
    custom_popup_html: t => '<b>'+t.name+'</b><br>'+t.milestone
  });
}
// Critical path: walk back from the last-ending phase
function isCritical(id) { /* standard longest-chain walk */ return critSet.has(id); }
function fmtDate(d) { return d.toISOString().slice(0,10); }

// Toggle button wires to buildGantt('human') / buildGantt('ai')
buildGantt('human');
```

Critical-path `critSet` — compute once after scheduling:
```js
const last = D.phases.reduce((a, b) => ends[b.id] > ends[a.id] ? b : a);
const critSet = new Set();
(function walk(id) {
  critSet.add(id);
  const deps = D.phases.find(p => p.id === id).deps;
  if (deps.length) walk(deps.reduce((a, b) => ends[b] > ends[a] ? b : a));
})(last.id);
```

Requirements:
- **Two modes, one toggle** — Human / AI-assisted; re-call `buildGantt(mode)` on click.
- **Relative labels** — Frappe Gantt shows real months from the computed anchor; a note under the chart states the anchor month (e.g. "Schedule anchored to Aug 2026") so the viewer knows when M1 is. Never invent a go-live date.
- **Critical path** — `custom_class: 'critical-bar'` gets a distinct CSS colour; total delivery floor stated in text below the chart.
- **Fixed phases** — P0/P14/P15/P16 use `fixed_months`; `phaseMonths()` returns it directly.
- **Print/PDF** — add `.gantt .bar { print-color-adjust: exact; }` so bars survive PDF export.
- State `total` duration in both modes under the chart (the floor nobody can beat by adding people).

### Timeline companion table spec

The table below the Gantt is the numeric companion to the visual. Column alignment must match cell content:

| Column | Header align | Cell align | Format |
|---|---|---|---|
| Phase | left | left | text, no-wrap |
| Duration (Human mo) | right | right | 1 decimal place |
| Duration (AI mo) | right | right | 1 decimal place |
| Milestone | left | left | text |

Apply alignment via `<colgroup>` or `class="text-right"` on both `<th>` and `<td>` — never align headers left while cells are right or vice-versa. Numeric columns are `whitespace-nowrap`.

```html
<div class="tbl-wrap overflow-x-auto rounded border border-slate-200">
<table class="w-full text-sm border-collapse mt-3">
  <colgroup>
    <col style="width:35%"><col style="width:20%"><col style="width:20%"><col style="width:25%">
  </colgroup>
  <thead>
    <tr>
      <th class="text-left  px-3 py-2 font-semibold">Phase</th>
      <th class="text-right px-3 py-2 font-semibold">Human mo</th>
      <th class="text-right px-3 py-2 font-semibold">AI mo</th>
      <th class="text-left  px-3 py-2 font-semibold">Milestone</th>
    </tr>
  </thead>
  <tbody>
    <!-- D.phases rendered here; numeric <td> must carry text-right to match headers -->
  </tbody>
</table>
</div>
```

### Calendar formula
```
Calendar months = total man-days ÷ team size ÷ 22 working days/month
Adjusted        = calendar months × 1.4  (real-world overhead)
```
The 1.4 overhead accounts for: sprint ceremonies, code reviews, blocked external dependencies
(third-party or regulator API approvals, procurement lead times), UAT cycles, integration debugging.
**Always present the ×1.4 column as the planning figure.**

---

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

If the function list includes an AI chatbot, **do not estimate until scope is locked**.
Mark as assumption and ask the PM:

- Who are the users? (end customers, internal staff, public, all)
- What knowledge base? (public site, internal docs, CRM, per-user account data)
- What is explicitly OUT of scope? (personal account access, transactional actions)
- LLM provider? (data residency and processing location matter for regulated clients)
- Rules-based FAQ widget or full conversational agent? (cost difference: 3–8 BE days)

Typical ranges once scope is confirmed:
- FAQ-only chatbot (public content, no personalisation): **3–5 BE days**
- Conversational agent (RAG over internal docs, no account data): **8–12 BE days**
- Full agentic assistant (account context, transactional actions): **15–25 BE days + privacy/compliance review**

---

## Step 9 — Maintenance & AMS phase (if in scope)

If the project contract includes a post-delivery Application Management & Support (AMS) phase,
add **P16 – Maintenance & AMS** to the WBS and Gantt. This is a **recurring annual budget**, not
a one-time delivery cost — always keep it separate from delivery totals in the estimate.

### P16 standard task template

Use the following tasks as a baseline; adjust quantities and day-rates per contract terms:

| WBS | Task | Category | Human d/mo | AI d/mo | Annual (×12) |
|---|---|---|---|---|---|
| P16.001 | Monthly security vulnerability scan + remediation | Security / MFA | 1.0 | 0.55 | 12 / 6.6 |
| P16.002 | Quarterly dependency & library updates | Infrastructure / CI-CD / DR | 0.17 | 0.09 | 2 / 1.1 |
| P16.003 | Annual penetration test coordination | Security / MFA | — | — | 1 / 0.55 (once) |
| P16.004 | Bug fix resolution (production issues) | Business Rules / Validation | 2.0 | 1.1 | 24 / 13.2 |
| P16.005 | Minor feature improvements & UI enhancements | Standard CRUD Module | 1 FE + 1 BE | 0.55+0.55 | 24 / 13.2 |
| P16.006 | API / header / dependency version updates | Standard Integration (known) | 0.5 | 0.28 | 6 / 3.3 |
| P16.007 | Performance monitoring & DB tuning | Infrastructure / CI-CD / DR | 0.5 | 0.28 | 6 / 3.3 |
| P16.008 | **Dedicated SLA support / assistance days** | Maintenance / Support | **N d/mo** | N×0.55 | Variable |

For P16.008, `N` = the contracted monthly SLA day allocation (typical: 3–10 days/month depending
on system criticality and team size).

### Saving rate for Maintenance / Support

Add `Maintenance / Support` to the Rates sheet/data: **45%** — mix of routine automated tasks
(AI strong) and production incident investigation (AI weaker).

### SLA day rollover rule

**MUST appear as assumption A-N in the Assumptions Register:**

> "Unspent monthly SLA support days (P16.008) roll over to minor feature development within the
> same quarter — not to the next contract year. Client maintains a prioritised feature backlog
> to absorb rollover days."

Rollover scope:
- ✅ Minor feature enhancements, technical debt, infra improvements
- ❌ Not convertible to fixed-schedule maintenance tasks (P16.001–P16.007)
- ❌ Not carried forward beyond the quarter

### Gantt entry

```json
{
  "id": "P16",
  "name": "Maintenance & AMS",
  "fixed_months": 12,
  "team": 2,
  "deps": ["P15"],
  "milestone": "AMS contract end / renewal"
}
```

Store as `fixed_months: 12`. Render as a dashed bar (same pattern as Discovery, UAT, Warranty).
P16 is **not** on the critical delivery path — it runs in parallel after go-live.

### Phase Summary display

Flag P16 rows in the Phase Summary with an **AMS badge** and an explanatory sub-row. Exclude P16
from the DELIVERY TOTAL row. Add a separate **AMS annual budget** row at the bottom showing
`d/yr` rather than total man-days, making clear it is a recurring cost, not a one-time figure.

---



## Rules

- **Anchor to existing estimates.** If the input WBS already has FE/BE figures per row, those are authoritative; do not change them — add AI FE and AI BE as derived columns.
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
- Total Dev man-days human and AI (FE+BE, before 2.5×)
- Full-team man-days human and AI ((FE+BE)×2.5)
- Contingency lines: Human +12% = X MD, AI-agent +20% = Y MD
- AI saving %
- Count of AI-filled rows (needs team review)
- Count of integration tasks; total overhead added (h-days, AI-days)
- Total tokens estimated (M), model used for cost, estimated cost — with risk flag if >$500
- Calibration mode (A borrowed / B thin / C own ledger) with done-task count `N`, reference project if borrowed, tokens/task and tasks/feature used, session dedup status
- Calendar months at recommended team size (×1.4 overhead)
- Top 3 risks
