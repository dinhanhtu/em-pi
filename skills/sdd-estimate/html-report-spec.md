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

