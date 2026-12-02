# Rules & Output Checklist

## Rules

**Input & estimation**
- Anchor to existing estimates. If the WBS already has FE/BE figures per row, those are authoritative; add AI FE and AI BE as derived columns only.
- Always estimate FE days and BE days independently per task; never collapse to a single "dev days" figure.
- Both Human and AI columns always shown side by side.
- Mark all non-confirmed items as assumptions with a ref code (A1–AN).
- No invented tech stacks. Use what is given, or propose two clearly labelled options.
- No flat AI multiplier. Apply category-specific saving rates; 50% across-the-board over-estimates benefit on security, integration, and infrastructure tasks.

**Ledger calibration**
- Read the ledger through `em metrics`, never raw SQL. It applies session dedup and integrity rules (`rust-cli/src/commands/metrics.rs`) and exits 1 when data is unusable. Raw `SUM()` over `time_spent_mins`/`total_tokens` overstates by ~5× (per-session values stamped on every task row).
- Never derive a saving rate from the ledger. `human_time_mins` is a sizing bucket, not a measurement (see `references/calibration.md` 0d).
- Never calibrate on estimated rows. `em metrics` excludes `tokens_estimated=1` from `Tokens / task` and warns on `/sdd-track` defaults (2000 / 6000 / 21000 / 22000). Honour those warnings.
- An empty ledger is not a clean ledger. Read the `Mode:` line first; Mode A → borrow with `em metrics -r <ref>` or use 0c baseline. Never report a calibration from zero rows.

**HTML report**
- Use CDN libraries freely. React, Vue, Alpine, Chart.js, ApexCharts, AG Grid, DataTables, Frappe Gantt, GSAP, Tailwind, Bootstrap — pin exact versions; keep choices consistent within one file.
- Inline JSON is always the data source. All estimate data in `<script type="application/json" id="data">`. Rendering layer reads from it — never hard-codes numbers into HTML.
- Required charts: role doughnut, role grouped bar, phase stacked bar, token cost bar. Optional: Pareto combo chart when WBS ≥ 100 rows.
- WBS tab uses a proper grid library. AG Grid Community (preferred) or DataTables — search, sort, filter, column resize out of the box; no custom JS filter loop.
- Totals rows at bottom only. Never inline.
- Calendar formula explicit: `days ÷ team ÷ 22 = X mo`; show ×1.4 adjusted column.
- Timeline includes fixed calendar phases. P0, P14, P15 are NOT derived from dev effort:
  | Phase | Default | Adjust when |
  |---|---|---|
  | Discovery & Planning (P0) | 3 weeks (0.75 mo) | 2 wks if scope pre-locked; 4 wks if complex |
  | UAT + Go-Live (P14) | 3 weeks (0.75 mo) | 4 wks for 10K+ user rollouts |
  | Warranty / Hypercare (P15) | 4 weeks (1.0 mo) | Extend per contract; include AMS handover |
  Store as `fixed_months` on the gantt entry; `months()` must check `fixed_months != null` and return it directly. P0 appears before P1; P1's `deps` include P0. Render fixed-phase bars with a dashed white border.
- HTML report is tabbed. All eleven tabs required (see Step 7) or the report is incomplete. Header, summary cards, and explainer stay outside the tab bar; print CSS expands all panels for PDF export.
- Timeline is internally consistent. Same phases and durations as the Gantt; dependency-driven bar positions; both Human and AI-assisted modes. Relative months (M1…) unless a real start date is supplied — never invent a go-live date.
- One color-token palette. `--brand-header: #1f3a63` for the page banner, every `<thead>`, and the active tab. Save-rate badges use shared `saveBadgeClass()` thresholds: ≥50% green / ≥35% orange / else red.
- Every plain HTML table gets a sticky header and sticky first column. Wrap in `.tbl-wrap`; AG Grid on the WBS tab is exempt (uses its own fixed header and `pinned: 'left'`). Every `<th>` sized to fit its header label without wrapping or clipping.

**XLSX**
- Derived XLSX cells are formulas; source cells are literals. Rates live once on a `Rates` sheet, referenced by lookup. `em estimate` writes every formula cell with a **cached result** (`Formula::set_result`), so calamine/pandas can read the workbook without Excel evaluating it.
- The HTML inline JSON remains the canonical data source for indexing, diffing, and quoting. The XLSX is for human reviewers who may want to edit a saving rate and see all figures update live.

## Output checklist

Report all of the following when done:

1. Paths to output files: XLSX and HTML
2. Input files indexed into RAG (Step 1 indexing): list paths and chunk count if split
3. Total human FE days and BE days (separately)
4. Total AI FE days and BE days (separately)
5. AI Self-Test overhead total (dev-days)
6. AI Total incl. self-test (AI FE + AI BE + AI Self-Test)
7. Total Dev man-days human and AI (FE+BE, before 2.5×; AI figure uses AI FE+BE only, self-test not multiplied)
8. Full-team man-days human and AI ((FE+BE)×2.5)
9. Raw AI saving % (implementation only, before self-test)
10. Effective AI saving % (implementation + self-test combined)
11. Contingency lines: Human +12% = X MD, AI-agent +20% = Y MD
12. Count of AI-filled rows (needs team review)
13. Count of integration tasks; total overhead added (h-days, AI-days)
14. Total tokens estimated (M), model used for cost, estimated cost — with risk flag if >$500
15. Calibration mode (A borrowed / B thin / C own ledger) with done-task count `N`, reference project if borrowed, tokens/task and tasks/feature used, session dedup status
16. Calendar months at recommended team size (×1.4 overhead)
17. Top 3 risks
