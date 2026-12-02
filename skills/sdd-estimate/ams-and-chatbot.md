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
- **Derived XLSX cells are formulas, source cells are literals.** Rates live once on a `Rates` sheet and are referenced by lookup. `em estimate` writes every formula cell with a cached result, so calamine/pandas can read the workbook without Excel evaluating it.
- **The HTML inline JSON is the canonical data source** for indexing, diffing, and quoting. The XLSX is for human reviewers who may edit a saving rate and see all figures update live.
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
