# Complexity tiers — indicative man-days per function

**Rough order-of-magnitude scoping numbers for the PBS workbook. Not a costed delivery estimate.**
These figures give the client a function-level role breakdown for quoting. For a calibrated delivery estimate — with AI saving rates, calendar, token cost, and phase timeline — run `/sdd-estimate` after the PBS is approved.

## Tier classification

Auto-classify by matching keywords in the function name + description (first match wins, top to bottom):

| Tier | Trigger keywords | FE | BE | QC | BA | Design | PM | Total |
|---|---|---|---|---|---|---|---|---|
| **INT** | migration, sync, cdc, import, ingest, load, write-back, integration, encrypt, entra, sso, mfa, rbac | 1 | 7 | 3 | 2 | 0.5 | 1.5 | 15 |
| **RPT** | dashboard, report, chart, burn rate, fee, ledger, metrics, calculate, policy engine | 5 | 5 | 3 | 2 | 3 | 1.5 | 19.5 |
| **CPX** | workflow, routing, escalation, SLA, approval, policy, validate, hierarchy, form generation, engine | 4 | 6 | 3 | 2.5 | 2 | 1.5 | 19 |
| **CRUD** | add, edit, remove — or no keyword match above | 3 | 3 | 2 | 1 | 1.5 | 1 | 11.5 |
| **SIMPLE** | view, list, search, filter, tracker, inbox, status, display, feed | 2 | 1.5 | 1 | 0.5 | 1 | 0.5 | 6.5 |
| **PLATFORM** | Set explicitly via `estimate_profile: "PLATFORM"` (shell, offline, packaging) | 12 | 6 | 6 | 1.5 | 4 | 2 | 31.5 |

## Override options per function row

| Field | Effect |
|---|---|
| `"estimate_profile": "CPX"` | Force a specific tier: INT \| RPT \| CPX \| CRUD \| SIMPLE \| PLATFORM |
| `"be_only": true` | Zero FE and Design; keep BE / QC / BA / PM |

Use `be_only: true` for any module the client wants as backend-only (e.g. a workflow engine reinstated without an admin UI).

## Totals

Each row: `Total = FE + BE + QC + BA + Design + PM`. The workbook adds a TOTAL row summing each role column.

## Calibrating to real velocity data

If the team has measured actuals, adjust the tier day-values before generating. Keep the tier names (`INT`, `RPT`, etc.) stable — existing input JSON files reference them by name.

## After the PBS — delivery estimate

The PBS tiers give a **scoping signal** (total man-days by role at function level). They do not account for:
- AI saving rates per task category
- Calendar months and concurrent team capacity
- Token cost and AI tooling overhead
- Measured actuals from comparable delivered projects

For the full delivery estimate, pass the approved PBS to `/sdd-estimate`:

```
/sdd-estimate <path-to-product-structure.xlsx>
```

`sdd-estimate` uses its own calibrated sizing heuristics (BE days/task bands, saving rates by category) independently of the PBS tiers. The PBS total is an input cross-check, not a direct feed — `sdd-estimate` re-derives effort from the task decomposition and calibrates from the SDD ledger.
