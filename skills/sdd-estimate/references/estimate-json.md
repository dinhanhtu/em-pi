# estimate.json — Field Reference

`em estimate example` prints a minimal valid file to start from.
`em estimate calc <file>` validates and shows all computed figures (exit 2 on error).
`em estimate build <file>` writes `{slug}-Estimate.xlsx` and `{slug}-Estimate.html`.

---

## Top-level fields

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | ✓ | Human-readable project name |
| `slug` | string | ✓ | URL-safe; used in output filenames |
| `date` | string | — | ISO-8601 (YYYY-MM-DD); defaults to today |
| `source_files` | string[] | — | Input docs this estimate was derived from |
| `tasks` | Task[] | ✓ | One entry per estimable function/feature |
| `phases` | Phase[] | ✓ | Delivery phases |
| `team_sizes` | number[] | — | Calendar table team sizes; default `[3,5,8,10]` |
| `recommended_team` | number | — | Highlighted row in Calendar; default 5 |
| `calendar_overhead` | number | — | Overhead multiplier; default 1.4 |
| `role_multipliers` | RoleMultipliers | — | Override default 7-role multipliers |
| `saving_rates` | SavingRateEntry[] | — | Override/extend saving-rate table |
| `self_test_rates` | SelfTestRateEntry[] | — | Override/extend self-test-rate table |
| `token_cost` | TokenCostInput | — | AI token cost; enables Token Cost tab |
| `day_rates` | DayRates | — | Day rates per role; enables Cost Breakdown tab |
| `risks` | Risk[] | — | Risk register |
| `assumptions` | Assumption[] | — | Assumptions register (A1–AN) |
| `next_steps` | NextStep[] | — | Ordered next steps |
| `calibration` | Calibration | — | Calibration provenance |
| `deadline` | string | — | ISO-8601 go-live date; enables Staffing Ramp tab |
| `target_team` | number | — | Target team headcount for staffing ramp |
| `ams` | AmsInput | — | AMS/chatbot section |

Unknown fields are **rejected** (deny_unknown_fields). Typos will cause a parse error.

---

## Task

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | ✓ | Unique WBS identifier, e.g. "P1.001" |
| `name` | string | ✓ | Task description |
| `phase` | string | ✓ | Must match a `Phase.id` |
| `category` | string | ✓ | Saving-rate category key (see defaults below) |
| `complexity` | string | ✓ | Self-test band: `trivial` \| `standard` \| `business-rule` \| `complex` \| `etl` |
| `source_ref` | string | — | SRS section reference |
| `fe` | number | ✓ | Human FE days (≥ 0) |
| `be` | number | ✓ | Human BE days (≥ 0) |
| `ai_filled` | bool | — | AI supplied these figures; needs team review |
| `optional` | bool | — | Excluded from CORE totals |
| `integration` | bool | — | External integration: adds +1.0 h-day / +0.55 AI-day overhead |
| `notes` | string | — | Freeform |

---

## Phase

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | ✓ | Unique phase identifier, e.g. "P1" |
| `name` | string | ✓ | Display name |
| `deps` | string[] | — | Phase IDs that must complete first |
| `fixed_months` | number | — | P0/P14/P15/P16: fixed duration, not derived from effort |
| `team` | number | — | Headcount for calendar calculation; falls back to `recommended_team` |
| `milestone` | string | — | Short description shown in Gantt tooltip |

**Standard fixed phases:**

| Phase | id | `fixed_months` default |
|---|---|---|
| Discovery & Planning | P0 | 0.75 (3 wks) |
| UAT + Go-Live | P14 | 0.75 (3 wks) |
| Warranty / Hypercare | P15 | 1.0 (4 wks) |
| Maintenance & AMS | P16 | 12.0 (annual) |

P0 must have `deps: []`; P1 must include `"P0"` in `deps`.

---

## Default saving rates

| Category key | Rate | Rationale |
|---|---|---|
| `Security / MFA` | 30% | Legal/regulatory; human expertise irreplaceable |
| `External integrations (unknown)` | 33% | Protocol debugging; can't test against real system |
| `Infrastructure / CI-CD / DR` | 35% | Architecture decisions are human |
| `ETL / data migration` | 35% | Schema mapping is manual |
| `Complex stateful logic` | 40% | Domain rules require a human SME |
| `Business rule / validation` | 42% | AI strong once rules are documented |
| `Standard integration (known API)` | 45% | AI generates client/mapping code well |
| `Maintenance / Support` | 45% | Mix of automated and investigation tasks |
| `Transactional flows` | 50% | Form CRUD + validation; AI strong |
| `Portal / kiosk / mobile UI` | 50% | State transitions are boilerplate |
| `Standard CRUD` | 55% | Controllers, DTOs, test stubs |
| `Reporting` | 55% | Templated SQL and PDF layout |
| `Tiny config variants` | 55% | Virtually all boilerplate |

Override any by adding an entry with the same category key to `saving_rates`.

---

## Default self-test rates (AI-assisted mode overhead)

| Complexity key | Overhead (d/task) | Applies to |
|---|---|---|
| `trivial` | 0.01 | Config variant / tiny flag |
| `standard` | 0.03 | Standard CRUD / reporting / portal UI |
| `business-rule` | 0.05 | Validation / transactional |
| `complex` | 0.08 | Stateful / integration / security |
| `etl` | 0.10 | ETL / migration / infra |

---

## TokenCostInput

```json
"token_cost": {
  "total_tokens": 500000,
  "models": [
    { "name": "claude-sonnet-4", "input_usd_per_m": 3.0, "output_usd_per_m": 15.0, "blend_usd_per_m": 6.0 }
  ]
}
```

Use `blend_usd_per_m` for the cost calculation. Risk flag fires when estimated cost > $500.

---

## Calibration

```json
"calibration": {
  "mode": "B",
  "n": 15,
  "reference_project": null,
  "tokens_per_task": 18300,
  "tasks_per_feature": 19,
  "session_dedup": true,
  "warnings": ["Thin ledger (n=15 < 30); using 0c baseline"]
}
```

| mode | Meaning |
|---|---|
| `A` | Borrowed from a comparable project |
| `B` | Thin (<30 done tasks); use 0c baseline |
| `C` | Own ledger (≥30 done tasks) |

---

## Validation errors

The tool exits 2 and prints all errors when:
- `slug` is empty
- `name` is empty
- Duplicate `task.id` values
- `task.fe` or `task.be` < 0
- `task.phase` references an unknown `Phase.id`
- A `Phase.deps` entry references an unknown `Phase.id`
- An unknown field is present (typo guard)
