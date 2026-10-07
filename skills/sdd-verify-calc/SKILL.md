---
name: sdd-verify-calc
description: "Investigative reconciliation of SRS formula vs DB oracle vs BE value vs UI number. Run when a dashboard metric may have drifted from business rules, or to pinpoint which layer diverges. Distinct from sdd-ac-verify (static code evidence), sdd-e2e (test scripts), and sdd-trace-audit (link checks). Trigger: verify calc, reconcile formula, check dashboard numbers, formula divergence."
tags: [sdd, verify, reconcile, formula, calc, oracle, divergence]
---

# SDD Verify Calc — Investigative Formula Reconciliation

Compares four values per metric per sampled entity:

1. **Oracle** — Rust `rust_decimal` result from SRS-derived SQL
2. **BE** — shell `be_probe` output from the backend service
3. **UI** — DOM text read via chrome-devtools MCP (read-only)
4. **SRS example** — expected value from `formulas.json[].examples`

Arithmetic comparison is done by the CLI, never by the model. The model only
extracts formulas and analyses divergences.

## How this skill differs from related skills

| Skill | What it does | When to use instead |
|---|---|---|
| `sdd-ac-verify` | Static code grep: does implementation evidence match AC text? | After coding, to check coverage |
| `sdd-e2e` | Generates Playwright test scripts from `testcases.json` (fixed fixtures) | To automate regression tests |
| `sdd-trace-audit` | Checks SRS→spec→testcases→tasks link chain | Before closing a feature |
| **`sdd-verify-calc`** | Runs live oracle SQL + BE probe + UI read and compares all four numbers | When a rendered number may differ from the SRS formula |

---

## Step 0 — Populate `formulas.json`

Create `specs/<slug>/formulas.json`. Each entry follows the CT-001 schema:

```jsonc
{
  "id": "utilisation_pct",          // kebab-case, unique
  "name": "Utilisation %",
  "srs_ref": "SRS §3.2.1",
  "expression": "booked_hours / available_hours * 100",
  "inputs": [
    { "name": "booked_hours",    "table": "bookings", "column": "hours",
      "filter": "status = 'confirmed'" },
    { "name": "available_hours", "table": "members",  "column": "capacity_hours" }
  ],
  "rounding": 2,                    // decimal places; omit for full precision
  "unit": "%",
  "examples": [                     // from SRS acceptance-criteria examples
    { "given": "booked=80 available=160", "expected": "50.00" }
  ],
  "selector": ".metric-utilisation", // optional CSS selector hint for UI read
  "be_probe": "curl -s http://localhost:3000/api/members/{{entity_id}}/utilisation",
  "be_probe_jq": ".data.utilisation_pct",  // optional: jq path into JSON output
  "status": "draft"                 // change to "confirmed" when human-reviewed
}
```

**Required fields** (confirmed formulas only): `id`, `name`, `expression`, `inputs`, `status`.  
Set `status: "confirmed"` only after you have verified the expression against the SRS.  
Drafts produce `WARN` only; no verdict is issued and no DB query runs.

---

## Step 1 — Validate formulas

```sh
em verify-calc validate-formulas specs/<slug>/formulas.json
```

- Prints `WARN <id>: draft (no verdict)` for each draft.
- Prints `ERROR <id>: missing field 'X'` for each invalid confirmed formula.
- Exit 0 = all confirmed formulas structurally valid.
- Exit 1 = at least one confirmed formula has missing required fields.

Fix all errors before proceeding.

---

## Step 2 — Review oracle SQL (show before running)

```sh
em verify-calc guard-sql --formula utilisation_pct \
  --formulas-file specs/<slug>/formulas.json
```

Prints the derived SQL to **stdout without executing it**. Verify it matches the
SRS intent. The guard rejects:

| Exit 1 error | Meaning |
|---|---|
| `guard: not_select` | SQL does not start with SELECT |
| `guard: disallowed_pattern(<desc>)` | Contains `--`, `/*`, or `;` |
| `guard: formula_not_found` | `--formula` id not in formulas file |
| `guard: formula_draft` | Formula is still draft |

---

## Step 3 — Read UI value via chrome-devtools MCP (read-only)

Open the page in a browser tab. Use `chrome_devtools_take_snapshot` or
`chrome_devtools_evaluate_script` to locate the rendered metric value by the
`selector` hint from `formulas.json` (e.g. `.metric-utilisation`), or by
matching the metric `name` label in the DOM text.

**Rules**:
- Never click anything that mutates state.
- Never compute or round numbers yourself — pass the raw string as `--ui-raw`.
- `--ui-raw` accepts US-format numbers only (`1,234.56`). EU-format strings
  (`1.234,56`) are rejected as `UNVERIFIABLE(ui_value_empty)` — convert to US
  format before passing, and say so in the report.
- If the page requires auth and the tab is unauthenticated, record
  `UNVERIFIABLE(ui_auth_required)` and proceed.

Pass the raw string to compare:
```sh
em verify-calc compare --formula utilisation_pct --slug <slug> \
  --ui-raw "50.00%"
```

---

## Step 4 — Run comparison

```sh
em verify-calc compare --formula utilisation_pct --slug <slug> \
  [--env staging,prod] [--confirm-prod] [--sample-size 5] [--ui-raw <string>]
```

- Selects 5 sample entity IDs: min, max, median, null/zero edge, random.
- Collects oracle (DB), BE (shell probe), and UI (normalised from `--ui-raw`).
- Writes JSON to `specs/<slug>/.verify-calc/<formula-id>.<env>.json`.
- Exit 0 always (even if all rows are `UNVERIFIABLE`) — investigation continues.
- Exit 1 only for: `--env prod` without `--confirm-prod`, or formula not found.

**Prod guard**: `--confirm-prod` is required for any prod env access and must be
explicitly set by the user for that run only. Prod is always read-only.

---

## Step 5 — Render report

```sh
em verify-calc render-report --slug <slug>
```

Reads all `specs/<slug>/.verify-calc/*.json` and writes
`specs/<slug>/calc-verify.md` with:

- Summary table: `formula | #MATCH | #BE≠ORACLE | #ORACLE≠SRS-example | #UI≠BE | #UNVERIFIABLE`
- Per-sample four-number rows with `file:line` divergence hints
- Divergence analysis and suggested routing (see table below)
- PII redacted: names/emails → `***`; entity IDs kept; no credentials

---

## Verdict and routing

| Verdict | Meaning | Suggested route |
|---|---|---|
| `MATCH` | All values agree within rounding tolerance | None |
| `BE≠ORACLE` | Backend result differs from SRS-derived SQL | `/sdd-fix` (BE computation) |
| `ORACLE≠SRS-example` | Oracle agrees internally but not with SRS example | Review SRS; `/sdd-specify` if spec is wrong |
| `UI≠BE` | UI renders a different number than the BE returns | FE fix (`/sdd-fix` or PR) |
| `UNVERIFIABLE(<reason>)` | Cannot collect one of the four values | Investigate reason (see table below) |

## UNVERIFIABLE reasons

| Reason | Cause | Action |
|---|---|---|
| `db_unreachable` | No DB connection | Check `sql_targets`; register credentials |
| `no_credentials` | Env not in `~/.config/em/secrets.env` | Run `find_db_credentials` to locate or register |
| `formula_draft` | Formula not confirmed | Review expression vs SRS; set `status: confirmed` |
| `empty_sample` | Table has no rows | Seed fixture data or skip |
| `schema_mismatch` | Column in `inputs` does not exist | Fix column name in `formulas.json` |
| `be_probe_error(<exit>)` | Shell probe exited non-zero | Check BE service is running; fix probe command |
| `be_probe_error(jq_not_found)` | `jq` binary absent | Install `jq` |
| `ui_element_not_found` | Selector/label not found in DOM | Update `selector` hint in `formulas.json` |
| `ui_value_empty` | Element found but text is empty or spinner | Wait for page load; re-read |
| `ui_auth_required` | Page requires login | Authenticate the browser tab first |
| `invalid_entity_id` | Entity ID rejected (length > 128, control chars, or NUL/newline) | Check the sample data source; filter out invalid entity IDs |

---

## Rules

- Numbers are compared by the CLI (Rust decimal), never by the model.
- Oracle SQL is derived from the SRS, never from the BE code.
- SRS-vs-oracle disagreement is reported; it is never silently resolved.
- All DB access is read-only (wrapped in `BEGIN READ ONLY` / `SET TRANSACTION READ ONLY`).
- Credentials never appear in stdout, stderr, or the report.
- A divergence is routed to `/sdd-fix` or `/sdd-feature`; this skill never fixes anything.
